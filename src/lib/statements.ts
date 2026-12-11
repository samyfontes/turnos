import "server-only";
import { db } from "./db";
import type { BillingPlan, Prisma } from "@/generated/prisma/client";
import { addDays, localDateOf, localToUtc } from "./time";
import { markPaid } from "./admin";
import { createStatementToken } from "./signed-links";
import { appUrl } from "./bookings";
import { sendEmailNow } from "./notifications/channels/email";
import { esc, layout } from "./notifications/templates";
import { BRAND_NAME } from "./brand";

const TZ = "America/Argentina/Mendoza";
export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// ───────────────────────── Períodos ─────────────────────────

export const periodOf = (d: Date, tz = TZ) => localDateOf(d, tz).slice(0, 7);

export function previousPeriod(period: string) {
  const [y, m] = period.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function nextPeriod(period: string) {
  const [y, m] = period.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

export function periodRange(period: string, tz = TZ) {
  return { start: localToUtc(`${period}-01`, 0, tz), end: localToUtc(`${nextPeriod(period)}-01`, 0, tz) };
}

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const periodLabel = (period: string) => `${MONTHS[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`;

// ───────────────────────── Uso del mes ─────────────────────────

export type Usage = {
  /** Reservados por el link (sin contar señas no pagadas) */
  online: number;
  /** De esos, cancelados después (por el cliente o el negocio) */
  onlineCancelled: number;
  /** Online, no cancelados y creados después de la prueba gratis → base del plan por turno */
  billableOnline: number;
  manual: number;
  emails: number;
  whatsappManual: number;
  whatsappAuto: number;
  completed: number;
  noShows: number;
  deposits: number;
  depositsArs: number;
};

const NOT_REAL = ["system:hold_expired", "system:checkout_failed"];

/** Uso de un mes de varios negocios. "Turno del mes" = reservado ese mes (createdAt), no atendido ese mes. */
export async function usageFor(subs: { businessId: string; trialEndsAt: Date | null }[], period: string): Promise<Map<string, Usage>> {
  const ids = subs.map((s) => s.businessId);
  const { start, end } = periodRange(period);
  const inRange = { gte: start, lt: end };
  const [bookings, emails, whatsapp, outcomes, reminded, payments] = await Promise.all([
    db.booking.findMany({
      where: { businessId: { in: ids }, createdAt: inRange },
      select: { businessId: true, source: true, status: true, cancelledBy: true, createdAt: true },
    }),
    db.notification.groupBy({ by: ["businessId"], where: { businessId: { in: ids }, channel: "EMAIL", status: "SENT", sentAt: inRange }, _count: { _all: true } }),
    db.notification.groupBy({ by: ["businessId"], where: { businessId: { in: ids }, channel: "WHATSAPP", status: "SENT", sentAt: inRange }, _count: { _all: true } }),
    db.booking.groupBy({ by: ["businessId", "status"], where: { businessId: { in: ids }, startsAt: inRange, status: { in: ["COMPLETED", "NO_SHOW"] } }, _count: { _all: true } }),
    db.booking.groupBy({ by: ["businessId"], where: { businessId: { in: ids }, whatsappRemindedAt: inRange }, _count: { _all: true } }),
    db.payment.groupBy({ by: ["businessId"], where: { businessId: { in: ids }, status: "APPROVED", createdAt: inRange }, _count: { _all: true }, _sum: { amountArs: true } }),
  ]);
  const map = new Map<string, Usage>();
  for (const s of subs) {
    const mine = bookings.filter((b) => b.businessId === s.businessId);
    const online = mine.filter((b) => b.source === "PUBLIC" && b.status !== "HOLD" && !NOT_REAL.includes(b.cancelledBy ?? ""));
    const cancelled = online.filter((b) => b.status === "CANCELLED");
    const trialEnd = s.trialEndsAt ?? start;
    const count = <T extends { businessId: string | null; _count: { _all: number } }>(rows: T[]) => rows.find((r) => r.businessId === s.businessId)?._count._all ?? 0;
    const pay = payments.find((p) => p.businessId === s.businessId);
    map.set(s.businessId, {
      online: online.length,
      onlineCancelled: cancelled.length,
      billableOnline: online.filter((b) => b.status !== "CANCELLED" && b.createdAt >= trialEnd).length,
      manual: mine.filter((b) => b.source === "MANUAL").length,
      emails: count(emails),
      whatsappManual: count(reminded),
      whatsappAuto: count(whatsapp),
      completed: outcomes.find((o) => o.businessId === s.businessId && o.status === "COMPLETED")?._count._all ?? 0,
      noShows: outcomes.find((o) => o.businessId === s.businessId && o.status === "NO_SHOW")?._count._all ?? 0,
      deposits: pay?._count._all ?? 0,
      depositsArs: pay?._sum.amountArs ?? 0,
    });
  }
  return map;
}

// ───────────────────────── Cálculo (puro) ─────────────────────────

export type PlanConfig = {
  plan: BillingPlan;
  priceArs: number;
  perBookingArs: number;
  includedBookings: number;
  capArs: number | null;
  whatsappAutoArs: number;
  discountPct: number;
  discountUntil: Date | null;
  trialEndsAt: Date | null;
};

export type Line = { label: string; detail?: string; qty: number; unitArs: number; amountArs: number };
export type Charges = { plan: BillingPlan; lines: Line[]; totalArs: number };

const DAY = 86_400_000;

/** Lo que corresponde cobrar por un mes. Pura: se testea sin base de datos. */
export function computeCharges(cfg: PlanConfig, u: Usage, period: string): Charges {
  const { start, end } = periodRange(period);
  const lines: Line[] = [];
  const trialEnd = cfg.trialEndsAt ?? start;

  if (trialEnd >= end) {
    lines.push({ label: "Período de prueba gratis", detail: "Este mes no se cobra", qty: 1, unitArs: 0, amountArs: 0 });
    return { plan: cfg.plan, lines, totalArs: 0 };
  }

  if (cfg.plan === "FIXED") {
    if (trialEnd > start) {
      // La prueba terminó a mitad de mes: se cobran los días restantes
      const days = Math.round((end.getTime() - start.getTime()) / DAY);
      const paidDays = Math.ceil((end.getTime() - trialEnd.getTime()) / DAY);
      const amount = Math.round((cfg.priceArs * paidDays) / days);
      lines.push({ label: "Plan mensual", detail: `${paidDays} de ${days} días (la prueba terminó el ${localDateOf(trialEnd, TZ).split("-").reverse().slice(0, 2).join("/")})`, qty: 1, unitArs: amount, amountArs: amount });
    } else {
      lines.push({ label: "Plan mensual", qty: 1, unitArs: cfg.priceArs, amountArs: cfg.priceArs });
    }
  } else {
    const billable = Math.max(0, u.billableOnline - cfg.includedBookings);
    lines.push({
      label: "Turnos reservados online",
      detail: [
        `${u.billableOnline} turnos`,
        cfg.includedBookings > 0 ? `${Math.min(cfg.includedBookings, u.billableOnline)} incluidos sin cargo` : "",
        u.onlineCancelled > 0 ? `no se cobran ${u.onlineCancelled} cancelados` : "",
      ].filter(Boolean).join(" · "),
      qty: billable,
      unitArs: cfg.perBookingArs,
      amountArs: billable * cfg.perBookingArs,
    });
    const cap = cfg.capArs === null ? cfg.priceArs : cfg.capArs;
    if (cap > 0 && billable * cfg.perBookingArs > cap) {
      const over = billable * cfg.perBookingArs - cap;
      lines.push({ label: "Tope mensual del plan", detail: `Nunca pagás más de $${cap.toLocaleString("es-AR")}`, qty: 1, unitArs: -over, amountArs: -over });
    }
  }

  if (cfg.whatsappAutoArs > 0 && u.whatsappAuto > 0) {
    lines.push({ label: "Recordatorios automáticos por WhatsApp", qty: u.whatsappAuto, unitArs: cfg.whatsappAutoArs, amountArs: u.whatsappAuto * cfg.whatsappAutoArs });
  }

  const subtotal = lines.reduce((s, l) => s + l.amountArs, 0);
  if (cfg.discountPct > 0 && subtotal > 0 && (!cfg.discountUntil || cfg.discountUntil > start)) {
    const off = Math.round((subtotal * cfg.discountPct) / 100);
    lines.push({ label: `Descuento ${cfg.discountPct}%`, detail: cfg.discountUntil ? `hasta ${localDateOf(cfg.discountUntil, TZ).split("-").reverse().join("/")}` : undefined, qty: 1, unitArs: -off, amountArs: -off });
  }
  return { plan: cfg.plan, lines, totalArs: Math.max(0, lines.reduce((s, l) => s + l.amountArs, 0)) };
}

export const otherPlan = (p: BillingPlan): BillingPlan => (p === "FIXED" ? "PER_BOOKING" : "FIXED");

// ───────────────────────── Vista de facturación (admin) ─────────────────────────

export async function getBillingOverview(period: string) {
  const subs = await db.subscription.findMany({
    include: {
      business: {
        select: {
          id: true, name: true, slug: true, phone: true, createdAt: true,
          memberships: { where: { role: "OWNER" }, select: { user: { select: { email: true } } } },
          statements: { where: { period }, take: 1 },
        },
      },
    },
    orderBy: { business: { name: "asc" } },
  });
  const usage = await usageFor(subs.map((s) => ({ businessId: s.businessId, trialEndsAt: s.trialEndsAt })), period);
  const rows = subs.map((s) => {
    const u = usage.get(s.businessId)!;
    const charges = computeCharges(s, u, period);
    const alt = computeCharges({ ...s, plan: otherPlan(s.plan) }, u, period);
    const statement = s.business.statements[0] ?? null;
    return { sub: s, business: s.business, usage: u, charges, alt, statement };
  });
  const live = rows.filter((r) => r.statement?.status !== "VOID");
  return {
    rows,
    totals: {
      toCharge: live.reduce((s, r) => s + (r.statement && r.statement.status !== "DRAFT" ? r.statement.totalArs : r.charges.totalArs), 0),
      paid: rows.filter((r) => r.statement?.status === "PAID").reduce((s, r) => s + r.statement!.totalArs, 0),
      pending: rows.filter((r) => r.statement?.status === "SENT").reduce((s, r) => s + r.statement!.totalArs, 0),
      online: rows.reduce((s, r) => s + r.usage.online, 0),
      emails: rows.reduce((s, r) => s + r.usage.emails, 0),
    },
  };
}

// ───────────────────────── Liquidaciones ─────────────────────────

export class StatementError extends Error {}

/** Genera (o recalcula, si sigue en borrador) la liquidación del mes. Una enviada o pagada no se toca: hay que anularla. */
export async function generateStatement(businessId: string, period: string, now = new Date()) {
  if (!PERIOD_RE.test(period)) throw new StatementError("Mes inválido");
  const sub = await db.subscription.findUnique({ where: { businessId } });
  if (!sub) throw new StatementError("El negocio no tiene suscripción");
  const existing = await db.statement.findUnique({ where: { businessId_period: { businessId, period } } });
  if (existing && existing.status !== "DRAFT" && existing.status !== "VOID")
    throw new StatementError("Ya está enviada o pagada: anulala para generarla de nuevo");
  const u = (await usageFor([{ businessId, trialEndsAt: sub.trialEndsAt }], period)).get(businessId)!;
  const charges = computeCharges(sub, u, period);
  const data = {
    status: "DRAFT" as const,
    plan: charges.plan,
    lines: charges.lines as unknown as Prisma.InputJsonValue,
    metrics: u as unknown as Prisma.InputJsonValue,
    totalArs: charges.totalArs,
    dueAt: localToUtc(addDays(localDateOf(now, TZ), 10), 0, TZ),
    sentAt: null,
    paidAt: null,
  };
  return db.statement.upsert({ where: { businessId_period: { businessId, period } }, create: { businessId, period, ...data }, update: data });
}

export const statementUrl = (id: string) => `${appUrl()}/liquidacion/${createStatementToken(id)}`;
export const statementNumber = (n: number) => `L-${String(n).padStart(4, "0")}`;

/** Manda la liquidación por email a los dueños y la marca como enviada. */
export async function sendStatement(id: string, now = new Date()) {
  const st = await db.statement.findUniqueOrThrow({
    where: { id },
    include: { business: { select: { name: true, memberships: { where: { role: "OWNER" }, select: { user: { select: { email: true } } } } } } },
  });
  if (st.status === "VOID") throw new StatementError("Está anulada");
  const url = statementUrl(st.id);
  const total = `$${st.totalArs.toLocaleString("es-AR")}`;
  const subject = `${BRAND_NAME}: tu resumen de ${periodLabel(st.period)} — ${total}`;
  const html = layout(
    `Resumen de ${periodLabel(st.period)}`,
    [
      `Hola! Te pasamos el detalle de ${BRAND_NAME} para <strong>${esc(st.business.name)}</strong>.`,
      `Total: <strong>${total}</strong>`,
      "Adentro tenés el detalle y los datos para pagar.",
    ],
    { label: "Ver el detalle", url },
  );
  const text = `Resumen de ${periodLabel(st.period)} de ${BRAND_NAME} para ${st.business.name}: ${total}. Detalle y datos de pago: ${url}`;
  for (const m of st.business.memberships) await sendEmailNow({ to: m.user.email, subject, html, text });
  if (st.status === "DRAFT") await db.statement.update({ where: { id }, data: { status: "SENT", sentAt: now } });
}

/** Solo marca como enviada (cuando la mandaste por WhatsApp). */
export async function markStatementSent(id: string, now = new Date()) {
  await db.statement.updateMany({ where: { id, status: "DRAFT" }, data: { status: "SENT", sentAt: now } });
}

/** Pagada: registra la fecha y extiende la suscripción un mes. Guarda cómo estaba la suscripción para poder deshacer. Idempotente. */
export async function markStatementPaid(id: string, now = new Date()) {
  const st = await db.statement.findUnique({ where: { id } });
  if (!st || (st.status !== "DRAFT" && st.status !== "SENT")) return false;
  const before = await db.subscription.findUnique({ where: { businessId: st.businessId } });
  const after = st.totalArs > 0 ? await markPaid(st.businessId, 1, now) : null;
  const res = await db.statement.updateMany({
    where: { id, status: { in: ["DRAFT", "SENT"] } },
    data: {
      status: "PAID",
      paidAt: now,
      prevSubStatus: after ? (before?.status ?? null) : null,
      prevPeriodEnd: after ? (before?.currentPeriodEnd ?? null) : null,
      paidPeriodEnd: after?.currentPeriodEnd ?? null,
    },
  });
  return res.count > 0;
}

/**
 * Deshacer "pagada" (te equivocaste de negocio, el pago rebotó…): vuelve a Enviada (o Borrador si nunca se envió)
 * y le saca a la suscripción el mes que había sumado. Si después se registraron otros pagos, solo resta ese mes.
 */
export async function unmarkStatementPaid(id: string) {
  return db.$transaction(async (tx) => {
    const st = await tx.statement.findUnique({ where: { id } });
    if (!st || st.status !== "PAID") return false;
    if (st.paidPeriodEnd) {
      const sub = await tx.subscription.findUnique({ where: { businessId: st.businessId } });
      if (sub?.currentPeriodEnd && sub.currentPeriodEnd.getTime() === st.paidPeriodEnd.getTime()) {
        // Nada cambió desde este pago: vuelve exactamente a como estaba
        await tx.subscription.update({
          where: { businessId: st.businessId },
          data: { status: st.prevSubStatus ?? sub.status, currentPeriodEnd: st.prevPeriodEnd },
        });
      } else if (sub?.currentPeriodEnd) {
        const back = new Date(sub.currentPeriodEnd);
        back.setMonth(back.getMonth() - 1);
        await tx.subscription.update({ where: { businessId: st.businessId }, data: { currentPeriodEnd: back } });
      }
    }
    await tx.statement.update({
      where: { id },
      data: { status: st.sentAt ? "SENT" : "DRAFT", paidAt: null, prevSubStatus: null, prevPeriodEnd: null, paidPeriodEnd: null },
    });
    return true;
  });
}

export async function voidStatement(id: string) {
  await db.statement.updateMany({ where: { id, status: { not: "PAID" } }, data: { status: "VOID" } });
}

/** Configuración del plan desde el admin. */
export async function updatePlan(businessId: string, cfg: Pick<PlanConfig, "plan" | "priceArs" | "perBookingArs" | "includedBookings" | "capArs" | "whatsappAutoArs" | "discountPct" | "discountUntil">) {
  await db.subscription.update({ where: { businessId }, data: cfg });
}
