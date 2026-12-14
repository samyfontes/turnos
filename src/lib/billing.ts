export type BillingState = "TRIAL" | "TRIAL_EXPIRED" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "NONE";

/** Estado efectivo de la suscripción (la columna status no cambia sola cuando vence la prueba o el período). */
export function billingState(
  sub: { status: string; trialEndsAt: Date; currentPeriodEnd: Date | null } | null | undefined,
  now: Date,
): BillingState {
  if (!sub) return "NONE";
  if (sub.status === "TRIAL") return sub.trialEndsAt.getTime() > now.getTime() ? "TRIAL" : "TRIAL_EXPIRED";
  if (sub.status === "ACTIVE") return !sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() > now.getTime() ? "ACTIVE" : "PAST_DUE";
  if (sub.status === "PAST_DUE") return "PAST_DUE";
  return "CANCELLED";
}

type SubLike = { status: string; trialEndsAt: Date; currentPeriodEnd: Date | null; pausedAt?: Date | null } | null | undefined;

/** Días que la página pública sigue tomando turnos después de vencer la prueba o el pago (no castigamos a sus clientes). */
export const GRACE_DAYS = 7;
const DAY = 86_400_000;

/**
 * ¿La página pública toma turnos? Venció la prueba o el pago → sigue GRACE_DAYS más y después se pausa.
 * Dado de baja o pausada a mano desde el admin → pausada ya. Sin suscripción (negocios de demo) → abierta.
 * `pausesAt`: cuándo se pausa (o se pausó); null si está al día.
 */
export function publicBooking(sub: SubLike, now: Date): { open: boolean; pausesAt: Date | null; overdueSince: Date | null } {
  const state = billingState(sub, now);
  if (sub?.pausedAt) return { open: false, pausesAt: sub.pausedAt, overdueSince: null };
  if (!sub || state === "TRIAL" || state === "ACTIVE" || state === "NONE") return { open: true, pausesAt: null, overdueSince: null };
  if (state === "CANCELLED") return { open: false, pausesAt: null, overdueSince: null };
  const overdueSince = state === "TRIAL_EXPIRED" ? sub.trialEndsAt : (sub.currentPeriodEnd ?? sub.trialEndsAt);
  const pausesAt = new Date(overdueSince.getTime() + GRACE_DAYS * DAY);
  return { open: now.getTime() < pausesAt.getTime(), pausesAt, overdueSince };
}
