import { describe, expect, it } from "vitest";
import { GRACE_DAYS, publicBooking } from "@/lib/billing";

const DAY = 86_400_000;
const NOW = new Date("2026-12-14T15:00:00Z");
const daysFromNow = (n: number) => new Date(NOW.getTime() + n * DAY);
const sub = (status: string, trialEndsAt: Date, currentPeriodEnd: Date | null = null) => ({ status, trialEndsAt, currentPeriodEnd });

describe("página pública según la suscripción", () => {
  it("en prueba o al día, abierta", () => {
    expect(publicBooking(sub("TRIAL", daysFromNow(3)), NOW)).toEqual({ open: true, pausesAt: null, overdueSince: null });
    expect(publicBooking(sub("ACTIVE", daysFromNow(-30), daysFromNow(10)), NOW).open).toBe(true);
  });

  it("sin suscripción (negocios de demo), abierta", () => {
    expect(publicBooking(null, NOW).open).toBe(true);
  });

  it(`prueba vencida: sigue ${GRACE_DAYS} días y después se pausa`, () => {
    const ended = daysFromNow(-2);
    const r = publicBooking(sub("TRIAL", ended), NOW);
    expect(r.open).toBe(true);
    expect(r.overdueSince).toEqual(ended);
    expect(r.pausesAt).toEqual(new Date(ended.getTime() + GRACE_DAYS * DAY));
    expect(publicBooking(sub("TRIAL", daysFromNow(-GRACE_DAYS)), NOW).open).toBe(false);
    expect(publicBooking(sub("TRIAL", daysFromNow(-30)), NOW).open).toBe(false);
  });

  it("pago vencido: cuenta desde el fin del período", () => {
    expect(publicBooking(sub("ACTIVE", daysFromNow(-60), daysFromNow(-3)), NOW).open).toBe(true);
    const late = publicBooking(sub("ACTIVE", daysFromNow(-60), daysFromNow(-8)), NOW);
    expect(late.open).toBe(false);
    expect(late.overdueSince).toEqual(daysFromNow(-8));
    expect(publicBooking(sub("PAST_DUE", daysFromNow(-60), daysFromNow(-1)), NOW).open).toBe(true);
  });

  it("dado de baja: pausada ya", () => {
    expect(publicBooking(sub("CANCELLED", daysFromNow(10)), NOW).open).toBe(false);
  });

  it("al registrar el pago o extender la prueba se reabre sola", () => {
    expect(publicBooking(sub("ACTIVE", daysFromNow(-30), daysFromNow(30)), NOW).open).toBe(true);
    expect(publicBooking(sub("TRIAL", daysFromNow(7)), NOW).open).toBe(true);
  });

  it("pausada a mano desde el admin: cerrada aunque esté al día", () => {
    expect(publicBooking({ ...sub("ACTIVE", daysFromNow(-30), daysFromNow(10)), pausedAt: daysFromNow(-1) }, NOW).open).toBe(false);
  });
});
