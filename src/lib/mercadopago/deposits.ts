import "server-only";
import { db } from "../db";
import { appUrl, confirmHeldBooking, manageUrl } from "../bookings";
import { createBookingToken } from "../signed-links";
import { enqueue } from "../notifications/outbox";
import { createPreference, getPayment, refundPayment, searchPaymentsByReference, type MpPayment } from "./api";
import { sellerAccessToken } from "./accounts";
import type { PaymentStatus } from "@/generated/prisma/enums";

/**
 * Flujo de la seña:
 *  1. createBooking deja el turno en HOLD (apartado HOLD_MINUTES).
 *  2. startDepositCheckout crea la preferencia de Checkout Pro en la cuenta del NEGOCIO → el cliente paga.
 *  3. Nos enteramos del pago por 3 vías, todas idempotentes y siempre re-consultando a la API:
 *     webhook, vuelta del cliente (back_url) y el cron (reconcileHeldDeposits).
 *  4. applyMpPayment: aprobado → CONFIRMED. Si el horario se perdió, o el turno ya estaba cancelado,
 *     se marca para devolver y processRefunds llama a la API (con reintentos por cron).
 */

export class DepositError extends Error {}

/** Crea (o reusa) el link de pago de la seña. Devuelve la URL de Checkout Pro. */
export async function startDepositCheckout(bookingId: string, now = new Date()): Promise<string> {
  const b = await db.booking.findUnique({
    where: { id: bookingId },
    include: { business: true, service: true, customer: true, payments: { orderBy: { createdAt: "desc" } } },
  });
  if (!b || b.status !== "HOLD" || !b.holdExpiresAt) throw new DepositError("Este turno no tiene una seña pendiente");
  if (b.holdExpiresAt.getTime() <= now.getTime()) throw new DepositError("Se venció el tiempo para pagar la seña");

  const existing = b.payments.find((p) => p.status === "PENDING" && p.checkoutUrl);
  if (existing?.checkoutUrl) return existing.checkoutUrl;

  const token = await sellerAccessToken(b.businessId, now);
  if (!token) throw new DepositError("El negocio no tiene Mercado Pago conectado");

  const payment = await db.payment.create({
    data: { businessId: b.businessId, bookingId: b.id, amountArs: b.depositArs },
  });
  const back = `${appUrl()}/api/mp/return?t=${createBookingToken(b.id)}`;
  const isPublicUrl = /^https:\/\//.test(appUrl());
  const pref = await createPreference(
    token,
    {
      items: [{ id: b.serviceId, title: `Seña ${b.service.name} — ${b.business.name}`.slice(0, 250), quantity: 1, unit_price: b.depositArs, currency_id: "ARS" }],
      payer: { email: b.customer.email ?? undefined, name: b.customer.name },
      external_reference: b.id,
      // Mercado Pago no acepta notificaciones ni auto_return a localhost: en local manda la vuelta del cliente + cron.
      ...(isPublicUrl
        ? { notification_url: `${appUrl()}/api/mp/webhook?b=${b.businessId}`, auto_return: "approved" as const }
        : {}),
      back_urls: { success: back, failure: back, pending: back },
      expires: true,
      expiration_date_to: b.holdExpiresAt.toISOString(),
      // Efectivo (Rapipago/Pago Fácil) acredita en días: no sirve para apartar un turno.
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }], installments: 1 },
      binary_mode: true, // aprobado o rechazado, sin "pendiente"
      statement_descriptor: b.business.name.slice(0, 22),
    },
    `pref:${payment.id}`,
  );
  await db.payment.update({ where: { id: payment.id }, data: { mpPreferenceId: pref.id, checkoutUrl: pref.init_point } });
  return pref.init_point;
}

function mapStatus(mp: string): PaymentStatus {
  if (mp === "approved") return "APPROVED";
  if (mp === "rejected" || mp === "cancelled") return "REJECTED";
  if (mp === "refunded" || mp === "charged_back") return "REFUNDED";
  return "PENDING";
}

export type ApplyResult = "CONFIRMED" | "ALREADY" | "REFUND" | "IGNORED" | "RECORDED";

/** Aplica el estado real de un pago de Mercado Pago. Idempotente: se puede llamar N veces con el mismo pago. */
export async function applyMpPayment(businessId: string, mp: MpPayment, now = new Date()): Promise<ApplyResult> {
  const bookingId = mp.external_reference;
  if (!bookingId) return "IGNORED";
  const status = mapStatus(mp.status);
  const mpPaymentId = String(mp.id);

  const result = await db.$transaction(async (tx) => {
    // Serializa webhook / vuelta / cron sobre el mismo turno
    const locked = await tx.$queryRaw<{ id: string; businessId: string; depositArs: number }[]>`
      SELECT id, "businessId", "depositArs" FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const booking = locked[0];
    if (!booking || booking.businessId !== businessId) return "IGNORED" as const;

    // Registrar el pago: completa el intento abierto (de la preferencia) o crea uno nuevo
    let row = await tx.payment.findUnique({ where: { mpPaymentId } });
    if (!row) {
      const open = await tx.payment.findFirst({ where: { bookingId, mpPaymentId: null }, orderBy: { createdAt: "desc" } });
      row = open
        ? await tx.payment.update({ where: { id: open.id }, data: { mpPaymentId } })
        : await tx.payment.create({ data: { businessId, bookingId, amountArs: Math.round(mp.transaction_amount), mpPaymentId } });
    }
    const wasApproved = row.status === "APPROVED" || row.status === "REFUNDED";
    row = await tx.payment.update({
      where: { id: row.id },
      data: {
        // Nunca "des-reembolsar": REFUNDED es final
        status: row.status === "REFUNDED" ? "REFUNDED" : status,
        mpStatusDetail: mp.status_detail ?? mp.status,
        amountArs: Math.round(mp.transaction_amount),
        ...(status === "REFUNDED" && !row.refundedAt ? { refundedAt: now } : {}),
      },
    });
    if (status !== "APPROVED") return "RECORDED" as const;
    if (wasApproved) return "ALREADY" as const;

    const requestRefund = async (reason: string) => {
      await tx.payment.update({ where: { id: row.id }, data: { refundRequestedAt: now, refundReason: reason } });
      return "REFUND" as const;
    };

    if (mp.currency_id && mp.currency_id !== "ARS") return requestRefund("wrong_currency");
    if (Math.round(mp.transaction_amount) < booking.depositArs) return requestRefund("amount_too_low");

    // ¿Ya había otra seña aprobada para este turno? (pagó dos veces) → devolver la segunda
    const other = await tx.payment.count({ where: { bookingId, status: "APPROVED", id: { not: row.id }, refundRequestedAt: null } });
    if (other > 0) return requestRefund("duplicate");

    const r = await confirmHeldBooking(tx, bookingId, now);
    if (r === "CONFIRMED") return "CONFIRMED" as const;
    if (r === "ALREADY") return "ALREADY" as const;
    return requestRefund(r === "SLOT_LOST" ? "slot_lost" : "booking_cancelled");
  });

  if (result === "REFUND") await processRefunds({ bookingId, now });
  return result;
}

/** Consulta un pago por id en la cuenta del negocio y lo aplica. */
export async function syncPaymentById(businessId: string, paymentId: string, now = new Date()) {
  const token = await sellerAccessToken(businessId, now);
  if (!token) return { result: "IGNORED" as const, payment: null };
  const payment = await getPayment(token, paymentId);
  return { result: await applyMpPayment(businessId, payment, now), payment };
}

/**
 * Cron: por si se perdió el webhook. Busca pagos de los turnos que siguen esperando seña
 * (incluidos los recién vencidos, ANTES de liberarlos) y los aplica.
 */
export async function reconcileHeldDeposits(now = new Date()) {
  const held = await db.booking.findMany({
    where: { status: "HOLD", payments: { some: { mpPreferenceId: { not: null } } } },
    select: { id: true, businessId: true },
    take: 50,
  });
  let confirmed = 0;
  for (const b of held) {
    try {
      const token = await sellerAccessToken(b.businessId, now);
      if (!token) continue;
      for (const p of await searchPaymentsByReference(token, b.id)) {
        if ((await applyMpPayment(b.businessId, p, now)) === "CONFIRMED") confirmed++;
      }
    } catch (err) {
      console.error("[mp] reconcile", b.id, err);
    }
  }
  return confirmed;
}

/** Devuelve las señas marcadas para devolución (y avisa al cliente). Reintentable. */
export async function processRefunds(opts: { bookingId?: string; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const pending = await db.payment.findMany({
    where: { status: "APPROVED", refundRequestedAt: { not: null }, mpPaymentId: { not: null }, ...(opts.bookingId ? { bookingId: opts.bookingId } : {}) },
    include: { booking: { include: { business: true, service: true, staff: true, customer: true } } },
    take: 50,
  });
  let refunded = 0;
  for (const p of pending) {
    try {
      const token = await sellerAccessToken(p.businessId, now);
      if (!token) throw new Error("Mercado Pago desconectado");
      await refundPayment(token, p.mpPaymentId!, `refund:${p.id}`);
      const b = p.booking;
      await db.$transaction(async (tx) => {
        await tx.payment.update({ where: { id: p.id }, data: { status: "REFUNDED", refundedAt: now, lastError: null } });
        if (b.customer.email) {
          await enqueue(tx, {
            template: "deposit_refunded",
            to: b.customer.email,
            payload: {
              businessName: b.business.name,
              businessPhone: b.business.phone,
              businessAddress: b.business.address,
              customerName: b.customer.name,
              serviceName: b.service.name,
              staffName: b.staff.name,
              startsAt: b.startsAt.toISOString(),
              timezone: b.business.timezone,
              priceArs: b.priceArs,
              manageUrl: manageUrl(b.id),
              refundArs: p.amountArs,
              reason: p.refundReason === "slot_lost" ? "slot_lost" : "cancelled",
            },
            businessId: b.businessId,
            bookingId: b.id,
            dedupeKey: `deposit_refunded:${p.id}`,
          });
        }
      });
      refunded++;
    } catch (err) {
      console.error("[mp] refund", p.id, err);
      await db.payment.update({ where: { id: p.id }, data: { lastError: String(err instanceof Error ? err.message : err).slice(0, 500) } });
    }
  }
  return refunded;
}
