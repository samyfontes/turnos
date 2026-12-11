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
