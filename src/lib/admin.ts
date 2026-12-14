import "server-only";
import { notFound } from "next/navigation";
import { db } from "./db";
import { getSession } from "./auth";

/** Admins de TurnOS (vos): emails separados por coma en ADMIN_EMAILS. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}

/** Para cualquiera que no sea admin, /admin no existe (404, no "prohibido"). */
export async function requireAdmin() {
  const session = await getSession();
  if (!session || !isAdminEmail(session.user.email)) notFound();
  return session.user;
}

const DAY = 86_400_000;

export type Health = "SETUP" | "NEW" | "COLD" | "ACTIVE";
export { billingState, type BillingState } from "./billing";
import { billingState, publicBooking } from "./billing";
import { DEMO_SLUGS } from "./demo";

export async function getAdminOverview(now = new Date()) {
  const d7 = new Date(now.getTime() - 7 * DAY);
  const d30 = new Date(now.getTime() - 30 * DAY);

  const [businesses, recent, lastBooking, workingStaff] = await Promise.all([
    db.business.findMany({
      where: { slug: { notIn: DEMO_SLUGS } }, // la demo no es un cliente
      orderBy: { createdAt: "desc" },
      include: {
        subscription: true,
        mpAccount: { select: { liveMode: true } },
        memberships: { where: { role: "OWNER" }, select: { user: { select: { email: true } } } },
        _count: { select: { services: { where: { active: true } }, staff: { where: { active: true } }, customers: true } },
      },
    }),
    // Turnos creados en los últimos 30 días (actividad) — liviano: solo lo necesario para contar
    db.booking.findMany({
      where: { createdAt: { gte: d30 }, business: { slug: { notIn: DEMO_SLUGS } } },
      select: { businessId: true, createdAt: true, source: true, status: true, customerConfirmedAt: true, whatsappRemindedAt: true, cancelledBy: true, depositArs: true },
    }),
    db.booking.groupBy({ by: ["businessId"], _max: { createdAt: true } }),
    // Negocios con al menos un profesional activo con horarios cargados
    db.staff.findMany({ where: { active: true, workingHours: { some: {} } }, select: { businessId: true }, distinct: ["businessId"] }),
  ]);

  const lastById = new Map(lastBooking.map((r) => [r.businessId, r._max.createdAt]));
  const withHours = new Set(workingStaff.map((s) => s.businessId));

  const rows = businesses.map((b) => {
    const mine = recent.filter((r) => r.businessId === b.id);
    const last7 = mine.filter((r) => r.createdAt >= d7);
    const missing: string[] = [];
    if (b._count.services === 0) missing.push("servicios");
    if (!withHours.has(b.id)) missing.push("horarios");
    if (!b.phone) missing.push("WhatsApp");
    if (!b.logoUpdatedAt) missing.push("logo");
    const lastAt = lastById.get(b.id) ?? null;
    const ageDays = (now.getTime() - b.createdAt.getTime()) / DAY;
    const health: Health =
      missing.includes("servicios") || missing.includes("horarios")
        ? "SETUP"
        : last7.length > 0
          ? "ACTIVE"
          : ageDays < 7 && !lastAt
            ? "NEW"
            : "COLD";
    const billing = billingState(b.subscription, now);
    const trialDaysLeft = b.subscription && billing === "TRIAL" ? Math.ceil((b.subscription.trialEndsAt.getTime() - now.getTime()) / DAY) : null;
    return {
      id: b.id,
      name: b.name,
      slug: b.slug,
      phone: b.phone,
      createdAt: b.createdAt,
      ownerEmails: b.memberships.map((m) => m.user.email),
      billing,
      /** Página pública: abierta, o cuándo se pausa / se pausó por falta de pago */
      publicBooking: publicBooking(b.subscription, now),
      pausedByAdmin: Boolean(b.subscription?.pausedAt),
      trialDaysLeft,
      trialEndsAt: b.subscription?.trialEndsAt ?? null,
      currentPeriodEnd: b.subscription?.currentPeriodEnd ?? null,
      priceArs: b.subscription?.priceArs ?? 0,
      mpConnected: Boolean(b.mpAccount),
      counts: b._count,
      missing,
      health,
      lastBookingAt: lastAt,
      bookings7d: last7.length,
      bookings30d: mine.length,
      public30d: mine.filter((r) => r.source === "PUBLIC").length,
      confirmed30d: mine.filter((r) => r.customerConfirmedAt).length,
      reminded30d: mine.filter((r) => r.whatsappRemindedAt).length,
      customerCancelled30d: mine.filter((r) => r.cancelledBy === "customer").length,
      noShow30d: mine.filter((r) => r.status === "NO_SHOW").length,
      deposits30d: mine.filter((r) => r.depositArs > 0 && r.status !== "HOLD" && r.cancelledBy !== "system:hold_expired").length,
    };
  });

  // Más urgente primero: prueba por vencer, después pagos vencidos, después el resto
  const urgency = (r: (typeof rows)[number]) =>
    r.billing === "TRIAL" && (r.trialDaysLeft ?? 99) <= 3 ? 0 : r.billing === "PAST_DUE" || r.billing === "TRIAL_EXPIRED" ? 1 : r.health === "COLD" || r.health === "SETUP" ? 2 : 3;
  rows.sort((a, b) => urgency(a) - urgency(b) || b.createdAt.getTime() - a.createdAt.getTime());

  return {
    rows,
    totals: {
      businesses: rows.length,
      trial: rows.filter((r) => r.billing === "TRIAL").length,
      paying: rows.filter((r) => r.billing === "ACTIVE").length,
      overdue: rows.filter((r) => r.billing === "PAST_DUE" || r.billing === "TRIAL_EXPIRED").length,
      mrrArs: rows.filter((r) => r.billing === "ACTIVE").reduce((s, r) => s + r.priceArs, 0),
      bookings7d: rows.reduce((s, r) => s + r.bookings7d, 0),
      public7d: recent.filter((r) => r.createdAt >= d7 && r.source === "PUBLIC").length,
    },
  };
}

function addMonths(d: Date, n: number) {
  const x = new Date(d);
  x.setMonth(x.getMonth() + n);
  return x;
}

/** Cobro manual (transferencia / link de pago): activa y suma meses desde hoy o desde el vencimiento, lo que sea más tarde. */
export async function markPaid(businessId: string, months: number, now = new Date()) {
  const sub = await db.subscription.findUnique({ where: { businessId } });
  // Desde lo que venza más tarde: el período pago vigente, la prueba gratis que le queda, u hoy
  const candidates = [now];
  if (sub?.status === "ACTIVE" && sub.currentPeriodEnd) candidates.push(sub.currentPeriodEnd);
  if (sub?.status === "TRIAL") candidates.push(sub.trialEndsAt);
  const from = new Date(Math.max(...candidates.map((d) => d.getTime())));
  const currentPeriodEnd = addMonths(from, months);
  return db.subscription.upsert({
    where: { businessId },
    create: { businessId, status: "ACTIVE", priceArs: 20000, trialEndsAt: now, currentPeriodEnd },
    update: { status: "ACTIVE", currentPeriodEnd, pausedAt: null }, // pagar reactiva
  });
}

/** Extiende la prueba N días (desde hoy si ya venció). */
export async function extendTrial(businessId: string, days: number, now = new Date()) {
  const sub = await db.subscription.findUnique({ where: { businessId } });
  if (sub && sub.status !== "TRIAL") throw new Error("Solo se extiende una prueba");
  const from = sub && sub.trialEndsAt > now ? sub.trialEndsAt : now;
  const trialEndsAt = new Date(from.getTime() + days * DAY);
  return db.subscription.upsert({
    where: { businessId },
    create: { businessId, status: "TRIAL", priceArs: 20000, trialEndsAt },
    update: { trialEndsAt, pausedAt: null },
  });
}

/** "Pausar página ya": corta las reservas online en el momento, sin esperar los 7 días de gracia. */
export async function pauseBusiness(businessId: string, now = new Date()) {
  return db.subscription.update({ where: { businessId }, data: { pausedAt: now } });
}

/** "Dar de baja": como pausar, pero queda como baja en los números. No se borra nada. */
export async function cancelBusiness(businessId: string) {
  return db.subscription.update({ where: { businessId }, data: { status: "CANCELLED", pausedAt: null } });
}

/**
 * "Reactivar": deshace la pausa o la baja. Vuelve al estado que corresponde por fechas
 * (si sigue debiendo más de 7 días, la regla automática la vuelve a pausar: ahí va "Registrar pago" o "Extender prueba").
 */
export async function reactivateBusiness(businessId: string) {
  const sub = await db.subscription.findUniqueOrThrow({ where: { businessId } });
  const status = sub.status === "CANCELLED" ? (sub.currentPeriodEnd ? "ACTIVE" : "TRIAL") : sub.status;
  return db.subscription.update({ where: { businessId }, data: { status, pausedAt: null } });
}

export async function setPrice(businessId: string, priceArs: number) {
  await db.subscription.update({ where: { businessId }, data: { priceArs } });
}
