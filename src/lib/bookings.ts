import "server-only";
import { db } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { computeSlots } from "./availability";
import { addDays, localDateOf, localToUtc, weekdayOf } from "./time";
import { normalizeArPhone } from "./phone";
import { createBookingToken, createUnsubscribeToken } from "./signed-links";
import { cancelPendingForBooking, enqueue, reminderTime } from "./notifications/outbox";
import type { BookingPayload } from "./notifications/templates";

type Tx = Prisma.TransactionClient;

export class BookingError extends Error {
  constructor(
    public code: "SLOT_TAKEN" | "INVALID" | "NOT_FOUND" | "TOO_LATE",
    message: string,
  ) {
    super(message);
  }
}

export const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

/** Cuánto tiempo queda apartado un turno mientras el cliente paga la seña. */
export const HOLD_MINUTES = 15;
export const manageUrl = (bookingId: string) => `${appUrl()}/t/${createBookingToken(bookingId)}`;

/** Postgres exclusion_violation (23P01): el constraint Booking_no_overlap rechazó el solape. */
function isOverlapError(err: unknown): boolean {
  const seen = new Set<unknown>();
  const walk = (e: unknown): boolean => {
    if (!e || typeof e !== "object" || seen.has(e)) return false;
    seen.add(e);
    const o = e as Record<string, unknown>;
    if (o.code === "23P01" || o.originalCode === "23P01") return true;
    if (typeof o.message === "string" && o.message.includes("Booking_no_overlap")) return true;
    return walk(o.cause) || walk(o.meta) || walk(o.driverAdapterError);
  };
  return walk(err);
}

// ───────────────────────── Disponibilidad ─────────────────────────

export type StaffSlots = { staffId: string; staffName: string; slots: Date[] };

/** Slots libres de un día para un servicio, por profesional (o para uno solo). */
export async function getDayAvailability(params: {
  businessId: string;
  serviceId: string;
  date: string;
  staffId?: string | null;
  /** Al mover un turno, que no se bloquee a sí mismo */
  excludeBookingId?: string;
  now?: Date;
}): Promise<StaffSlots[]> {
  const now = params.now ?? new Date();
  const business = await db.business.findUniqueOrThrow({ where: { id: params.businessId } });
  const service = await db.service.findFirst({
    where: { id: params.serviceId, businessId: business.id, active: true },
  });
  if (!service) return [];

  // Fuera de la ventana de reserva
  const today = localDateOf(now, business.timezone);
  if (params.date < today || params.date > addDays(today, business.maxDaysAhead)) return [];

  const dayStart = localToUtc(params.date, 0, business.timezone);
  const dayEnd = localToUtc(addDays(params.date, 1), 0, business.timezone);
  const weekday = weekdayOf(params.date);

  // Cierres del local (feriados, vacaciones): bloquean a todos
  const closures = await db.businessClosure.findMany({
    where: { businessId: business.id, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } },
    select: { startsAt: true, endsAt: true },
  });

  const staff = await db.staff.findMany({
    where: {
      businessId: business.id,
      active: true,
      services: { some: { serviceId: service.id } },
      ...(params.staffId ? { id: params.staffId } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      workingHours: { where: { weekday } },
      timeOff: { where: { startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } } },
      bookings: {
        where: {
          startsAt: { lt: dayEnd },
          endsAt: { gt: dayStart },
          OR: [{ status: "CONFIRMED" }, { status: "HOLD", holdExpiresAt: { gt: now } }],
          ...(params.excludeBookingId ? { NOT: { id: params.excludeBookingId } } : {}),
        },
        select: { startsAt: true, endsAt: true },
      },
    },
  });

  return staff.map((s) => ({
    staffId: s.id,
    staffName: s.name,
    slots: computeSlots({
      date: params.date,
      timezone: business.timezone,
      durationMinutes: service.durationMinutes,
      stepMinutes: business.slotStepMinutes,
      windows: s.workingHours,
      busy: [...s.bookings, ...s.timeOff, ...closures],
      now,
      minNoticeMinutes: business.minNoticeMinutes,
    }),
  }));
}

// ───────────────────────── Crear ─────────────────────────

export type CreateBookingInput = {
  businessId: string;
  serviceId: string;
  /** null = "cualquier profesional" (se asigna el primero libre) */
  staffId: string | null;
  startsAt: Date;
  customer: { name: string; phone: string; email?: string | null };
  source: "PUBLIC" | "MANUAL";
  notes?: string | null;
  now?: Date;
};

export async function createBooking(input: CreateBookingInput) {
  const now = input.now ?? new Date();
  const name = input.customer.name.trim();
  const phone = normalizeArPhone(input.customer.phone);
  const email = input.customer.email?.trim().toLowerCase() || null;
  if (!name) throw new BookingError("INVALID", "Falta el nombre");
  if (!phone) throw new BookingError("INVALID", "El teléfono no parece válido");
  if (input.source === "PUBLIC" && !email) throw new BookingError("INVALID", "Falta el email");

  const service = await db.service.findFirst({
    where: { id: input.serviceId, businessId: input.businessId, active: true },
    include: { business: true },
  });
  if (!service) throw new BookingError("NOT_FOUND", "Servicio no encontrado");
  const business = service.business;
  // Seña: solo en reservas públicas, y solo si el negocio tiene Mercado Pago conectado
  // (si no, el servicio se reserva sin seña en vez de quedar irreservable).
  const requiresDeposit =
    input.source === "PUBLIC" &&
    service.depositArs > 0 &&
    (await db.mercadoPagoAccount.count({ where: { businessId: business.id } })) > 0;
  const endsAt = new Date(input.startsAt.getTime() + service.durationMinutes * 60_000);

  // Candidatos: para reservas públicas, solo profesionales con ese horario libre según su agenda.
  // Para manuales, el dueño puede cargar fuera de horario (el constraint igual impide solapes).
  let candidates: string[];
  if (input.source === "PUBLIC") {
    const date = localDateOf(input.startsAt, business.timezone);
    const availability = await getDayAvailability({
      businessId: business.id,
      serviceId: service.id,
      date,
      staffId: input.staffId,
      now,
    });
    candidates = availability
      .filter((a) => a.slots.some((s) => s.getTime() === input.startsAt.getTime()))
      .map((a) => a.staffId);
    if (candidates.length === 0) throw new BookingError("SLOT_TAKEN", "Ese horario ya no está disponible");
  } else {
    if (!input.staffId) throw new BookingError("INVALID", "Elegí un profesional");
    candidates = [input.staffId];
  }

  for (const staffId of candidates) {
    try {
      return await db.$transaction(async (tx) => {
        // Liberar HOLDs vencidos de este profesional para que no bloqueen el constraint
        await tx.booking.updateMany({
          where: { staffId, status: "HOLD", holdExpiresAt: { lt: now } },
          data: { status: "CANCELLED", cancelledAt: now, cancelledBy: "system:hold_expired" },
        });

        const customer = await tx.customer.upsert({
          where: { businessId_phone: { businessId: business.id, phone } },
          create: { businessId: business.id, name, phone, email },
          update: { name, ...(email ? { email } : {}) },
        });

        const booking = await tx.booking.create({
          data: {
            businessId: business.id,
            staffId,
            serviceId: service.id,
            customerId: customer.id,
            startsAt: input.startsAt,
            endsAt,
            status: requiresDeposit ? "HOLD" : "CONFIRMED",
            source: input.source,
            priceArs: service.priceArs,
            depositArs: requiresDeposit ? service.depositArs : 0,
            holdExpiresAt: requiresDeposit ? new Date(now.getTime() + HOLD_MINUTES * 60_000) : null,
            notes: input.notes ?? null,
          },
          include: fullInclude,
        });

        // Con seña, los avisos salen cuando se confirma el pago (confirmHeldBooking).
        if (!requiresDeposit) await enqueueConfirmed(tx, booking, now);
        return booking;
      });
    } catch (err) {
      if (isOverlapError(err)) continue; // otro cliente ganó este profesional; probar el siguiente
      throw err;
    }
  }
  throw new BookingError("SLOT_TAKEN", "Ese horario ya no está disponible");
}

const fullInclude = { staff: true, service: true, customer: true, business: true } as const;
type FullBooking = Prisma.BookingGetPayload<{ include: typeof fullInclude }>;

function payloadOf(b: FullBooking): BookingPayload {
  return {
    businessName: b.business.name,
    businessPhone: b.business.phone,
    businessAddress: b.business.address,
    customerName: b.customer.name,
    serviceName: b.service.name,
    staffName: b.staff.name,
    startsAt: b.startsAt.toISOString(),
    timezone: b.business.timezone,
    priceArs: b.priceArs,
    ...(b.depositArs > 0 && b.status !== "HOLD" ? { depositArs: b.depositArs } : {}),
    manageUrl: manageUrl(b.id),
    panelUrl: `${appUrl()}/panel`,
    unsubscribeUrl: `${appUrl()}/baja/${createUnsubscribeToken(b.customerId)}`,
  };
}

async function ownerEmails(tx: Tx, businessId: string) {
  const owners = await tx.membership.findMany({
    where: { businessId, role: "OWNER" },
    select: { user: { select: { email: true } } },
  });
  return owners.map((o) => o.user.email);
}

async function enqueueConfirmed(tx: Tx, b: FullBooking, now: Date) {
  const payload = payloadOf(b);
  if (b.customer.email) {
    await enqueue(tx, {
      template: "booking_confirmed",
      to: b.customer.email,
      payload,
      businessId: b.businessId,
      bookingId: b.id,
      dedupeKey: `booking_confirmed:${b.id}`,
    });
    await enqueueReminder(tx, b, payload, now);
  }
  // Al dueño solo le avisamos de las reservas que no cargó él
  if (b.source === "PUBLIC") {
    for (const to of await ownerEmails(tx, b.businessId)) {
      await enqueue(tx, {
        template: "owner_new_booking",
        to,
        payload,
        businessId: b.businessId,
        bookingId: b.id,
        dedupeKey: `owner_new_booking:${b.id}:${to}`,
      });
    }
  }
}

/** Recordatorio por email. La clave incluye el horario: si el turno se mueve, se programa uno nuevo. */
async function enqueueReminder(tx: Tx, b: FullBooking, payload: BookingPayload, now: Date) {
  if (!b.customer.email) return;
  const at = reminderTime(b.startsAt, now);
  if (!at) return;
  await enqueue(tx, {
    template: "booking_reminder",
    to: b.customer.email,
    payload,
    scheduledFor: at,
    businessId: b.businessId,
    bookingId: b.id,
    dedupeKey: `booking_reminder:${b.id}:${b.startsAt.toISOString()}`,
  });
}

/**
 * Pasa un turno de HOLD (esperando seña) a CONFIRMED y encola los avisos. Idempotente.
 * Si el HOLD ya se había liberado por vencido, intenta recuperarlo; si el horario ya lo tomó
 * otro, devuelve "SLOT_LOST" (quien llama devuelve la seña).
 */
export async function confirmHeldBooking(tx: Tx, bookingId: string, now: Date): Promise<"CONFIRMED" | "ALREADY" | "SLOT_LOST" | "NOT_HELD"> {
  const b = await tx.booking.findUnique({ where: { id: bookingId }, include: fullInclude });
  if (!b) return "NOT_HELD";
  if (b.status === "CONFIRMED" || b.status === "COMPLETED" || b.status === "NO_SHOW") return "ALREADY";
  const expiredHold = b.status === "CANCELLED" && b.cancelledBy === "system:hold_expired";
  if (b.status !== "HOLD" && !expiredHold) return "NOT_HELD";
  if (expiredHold) {
    // Recuperar el horario: el constraint anti-solape decide si sigue libre. SAVEPOINT para no abortar la tx.
    await tx.$executeRawUnsafe("SAVEPOINT reinstate");
    try {
      await tx.$executeRaw`UPDATE "Booking" SET status = 'CONFIRMED', "cancelledAt" = NULL, "cancelledBy" = NULL, "holdExpiresAt" = NULL, "updatedAt" = now() WHERE id = ${b.id}`;
      await tx.$executeRawUnsafe("RELEASE SAVEPOINT reinstate");
    } catch (err) {
      await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT reinstate");
      if (isOverlapError(err)) return "SLOT_LOST";
      throw err;
    }
  } else {
    await tx.booking.update({ where: { id: b.id }, data: { status: "CONFIRMED", holdExpiresAt: null } });
  }
  const confirmed = await tx.booking.findUniqueOrThrow({ where: { id: b.id }, include: fullInclude });
  await enqueueConfirmed(tx, confirmed, now);
  return "CONFIRMED";
}

// ───────────────────────── Cancelar / confirmar ─────────────────────────

export async function cancelBooking(params: {
  bookingId: string;
  by: "customer" | "business";
  userId?: string;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  return db.$transaction(async (tx) => {
    const b = await tx.booking.findUnique({ where: { id: params.bookingId }, include: fullInclude });
    if (!b) throw new BookingError("NOT_FOUND", "Turno no encontrado");
    if (b.status === "CANCELLED") return b;
    if (b.status !== "CONFIRMED" && b.status !== "HOLD")
      throw new BookingError("INVALID", "Este turno ya no se puede cancelar");
    if (params.by === "customer") {
      const limit = b.startsAt.getTime() - b.business.cancelUntilHours * 3_600_000;
      if (now.getTime() > limit)
        throw new BookingError(
          "TOO_LATE",
          `Solo se puede cancelar hasta ${b.business.cancelUntilHours} h antes. Escribile al negocio.`,
        );
    }

    const updated = await tx.booking.update({
      where: { id: b.id },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        cancelledBy: params.by === "customer" ? "customer" : `user:${params.userId ?? "?"}`,
      },
      include: fullInclude,
    });
    await cancelPendingForBooking(tx, b.id);
    // Si había seña cobrada, se devuelve (la API se llama fuera de la tx: ver processRefunds)
    await tx.payment.updateMany({
      where: { bookingId: b.id, status: "APPROVED", refundRequestedAt: null },
      data: { refundRequestedAt: now, refundReason: params.by === "customer" ? "customer_cancelled" : "business_cancelled" },
    });

    const payload = payloadOf(updated);
    if (params.by === "customer") {
      for (const to of await ownerEmails(tx, b.businessId)) {
        await enqueue(tx, { template: "owner_booking_cancelled", to, payload, businessId: b.businessId, bookingId: b.id });
      }
    } else if (b.customer.email) {
      await enqueue(tx, { template: "booking_cancelled", to: b.customer.email, payload, businessId: b.businessId, bookingId: b.id });
    }
    return updated;
  });
}

// ───────────────────────── Mover ─────────────────────────

/**
 * El negocio mueve un turno confirmado a otro horario (y/o profesional). Mantiene servicio, precio y seña.
 * Como en la carga manual, se puede fuera de horario; el constraint impide solapes.
 * Se cancelan los avisos pendientes del horario viejo, se avisa al cliente y se programa el recordatorio nuevo.
 */
export async function rescheduleBooking(params: {
  bookingId: string;
  businessId: string;
  startsAt: Date;
  staffId?: string;
  notifyCustomer?: boolean;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  try {
    return await db.$transaction(async (tx) => {
      const b = await tx.booking.findFirst({ where: { id: params.bookingId, businessId: params.businessId }, include: fullInclude });
      if (!b) throw new BookingError("NOT_FOUND", "Turno no encontrado");
      if (b.status !== "CONFIRMED") throw new BookingError("INVALID", "Solo se pueden mover turnos confirmados");
      if (params.startsAt.getTime() < now.getTime()) throw new BookingError("INVALID", "El nuevo horario ya pasó");
      const staffId = params.staffId ?? b.staffId;
      if (staffId !== b.staffId) {
        const ok = await tx.staff.count({ where: { id: staffId, businessId: params.businessId, active: true } });
        if (!ok) throw new BookingError("NOT_FOUND", "Profesional no encontrado");
      }
      if (staffId === b.staffId && params.startsAt.getTime() === b.startsAt.getTime()) return b;

      // Liberar HOLDs vencidos de ese profesional para que no bloqueen el constraint
      await tx.booking.updateMany({
        where: { staffId, status: "HOLD", holdExpiresAt: { lt: now } },
        data: { status: "CANCELLED", cancelledAt: now, cancelledBy: "system:hold_expired" },
      });
      const duration = b.endsAt.getTime() - b.startsAt.getTime();
      const moved = await tx.booking.update({
        where: { id: b.id },
        data: {
          staffId,
          startsAt: params.startsAt,
          endsAt: new Date(params.startsAt.getTime() + duration),
          // Lo que el cliente confirmó / se le recordó era para el horario viejo
          customerConfirmedAt: null,
          whatsappRemindedAt: null,
        },
        include: fullInclude,
      });
      await cancelPendingForBooking(tx, b.id, ["booking_reminder", "booking_confirmed", "booking_rescheduled"]);
      const payload = payloadOf(moved);
      if (moved.customer.email && params.notifyCustomer !== false) {
        await enqueue(tx, {
          template: "booking_rescheduled",
          to: moved.customer.email,
          payload: { ...payload, previousStartsAt: b.startsAt.toISOString() },
          businessId: b.businessId,
          bookingId: b.id,
        });
      }
      await enqueueReminder(tx, moved, payload, now);
      return moved;
    });
  } catch (err) {
    if (isOverlapError(err)) throw new BookingError("SLOT_TAKEN", "Ese horario se pisa con otro turno");
    throw err;
  }
}

/** El cliente tocó "Sí, voy" en el recordatorio. */
export async function confirmAttendance(bookingId: string, now = new Date()) {
  const b = await db.booking.findUnique({ where: { id: bookingId } });
  if (!b) throw new BookingError("NOT_FOUND", "Turno no encontrado");
  if (b.status !== "CONFIRMED") return b;
  if (b.customerConfirmedAt) return b;
  return db.booking.update({ where: { id: bookingId }, data: { customerConfirmedAt: now } });
}

/** "Vino" / "No vino". Se puede desde la hora de inicio (a los 15 min ya se sabe si no vino), no antes. */
export async function setBookingOutcome(bookingId: string, businessId: string, status: "COMPLETED" | "NO_SHOW", now = new Date()) {
  const res = await db.booking.updateMany({
    where: { id: bookingId, businessId, status: "CONFIRMED", startsAt: { lte: now } },
    data: { status },
  });
  if (res.count === 0) throw new BookingError("INVALID", "No se pudo actualizar el turno");
}

/** Deshacer "Vino" / "No vino" (se tocó el botón equivocado): vuelve a confirmado. */
export async function undoBookingOutcome(bookingId: string, businessId: string) {
  const res = await db.booking.updateMany({
    where: { id: bookingId, businessId, status: { in: ["COMPLETED", "NO_SHOW"] } },
    data: { status: "CONFIRMED" },
  });
  if (res.count === 0) throw new BookingError("INVALID", "No se pudo actualizar el turno");
}

/** Turnos de días anteriores (últimos 30) que quedaron sin marcar si vinieron. */
export async function pendingOutcomes(businessId: string, todayStart: Date, staffId: string | null = null) {
  const where = {
    businessId,
    ...(staffId ? { staffId } : {}),
    status: "CONFIRMED" as const,
    startsAt: { lt: todayStart, gte: new Date(todayStart.getTime() - 30 * 86_400_000) },
  };
  const [count, oldest] = await Promise.all([
    db.booking.count({ where }),
    db.booking.findFirst({ where, orderBy: { startsAt: "asc" }, select: { startsAt: true } }),
  ]);
  return { count, oldest: oldest?.startsAt ?? null };
}

/** Cron: libera HOLDs vencidos (señas no pagadas). */
export async function releaseExpiredHolds(now = new Date()) {
  const res = await db.booking.updateMany({
    where: { status: "HOLD", holdExpiresAt: { lt: now } },
    data: { status: "CANCELLED", cancelledAt: now, cancelledBy: "system:hold_expired" },
  });
  return res.count;
}
