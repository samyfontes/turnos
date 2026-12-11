import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("@/lib/notifications/channels/email", () => ({
  sendEmailNow: vi.fn(async (m: { to: string; subject: string; text: string }) => {
    sent.push(m);
    return { providerMessageId: "test" };
  }),
}));

const { computeCharges, generateStatement, markStatementPaid, periodRange, sendStatement, statementUrl, unmarkStatementPaid, usageFor, voidStatement } = await import("@/lib/statements");
const { verifyStatementToken, createBookingToken, verifyBookingToken } = await import("@/lib/signed-links");
const { localToUtc } = await import("@/lib/time");

const TZ = "America/Argentina/Mendoza";
const PERIOD = "2026-11";
const zero = { online: 0, onlineCancelled: 0, billableOnline: 0, manual: 0, emails: 0, whatsappManual: 0, whatsappAuto: 0, completed: 0, noShows: 0, deposits: 0, depositsArs: 0 };
const cfg = {
  plan: "FIXED" as const,
  priceArs: 20000,
  perBookingArs: 300,
  includedBookings: 0,
  capArs: null,
  whatsappAutoArs: 0,
  discountPct: 0,
  discountUntil: null,
  trialEndsAt: new Date("2026-10-01T00:00:00Z"),
};

describe("cálculo de la liquidación (puro)", () => {
  it("plan fijo: precio del mes", () => {
    expect(computeCharges(cfg, zero, PERIOD).totalArs).toBe(20000);
  });

  it("plan fijo: la prueba terminó a mitad de mes → se cobran los días restantes", () => {
    const r = computeCharges({ ...cfg, trialEndsAt: localToUtc("2026-11-16", 0, TZ) }, zero, PERIOD);
    expect(r.totalArs).toBe(10000); // 15 de 30 días
    expect(r.lines[0].detail).toContain("15 de 30 días");
  });

  it("todo el mes en prueba → $0", () => {
    const r = computeCharges({ ...cfg, trialEndsAt: localToUtc("2026-12-05", 0, TZ) }, { ...zero, billableOnline: 50 }, PERIOD);
    expect(r.totalArs).toBe(0);
    expect(r.lines[0].label).toMatch(/prueba/);
  });

  it("por turno: incluidos, cancelados no se cobran y tope", () => {
    const per = { ...cfg, plan: "PER_BOOKING" as const, includedBookings: 10 };
    expect(computeCharges(per, { ...zero, online: 32, onlineCancelled: 2, billableOnline: 30 }, PERIOD).totalArs).toBe(20 * 300);
    // 100 turnos → $27.000, pero el tope (= precio fijo) es $20.000
    const capped = computeCharges(per, { ...zero, billableOnline: 100 }, PERIOD);
    expect(capped.totalArs).toBe(20000);
    expect(capped.lines.some((l) => l.label.includes("Tope"))).toBe(true);
    // Sin tope
    expect(computeCharges({ ...per, capArs: 0 }, { ...zero, billableOnline: 100 }, PERIOD).totalArs).toBe(27000);
  });

  it("descuento de pioneros vigente y vencido; WhatsApp automático", () => {
    const d = { ...cfg, discountPct: 50, discountUntil: localToUtc("2027-05-01", 0, TZ), whatsappAutoArs: 40 };
    const r = computeCharges(d, { ...zero, whatsappAuto: 100 }, PERIOD);
    expect(r.totalArs).toBe((20000 + 4000) / 2);
    expect(computeCharges({ ...d, discountUntil: localToUtc("2026-10-15", 0, TZ) }, zero, PERIOD).totalArs).toBe(20000);
  });

  it("los meses se cortan a la hora de Mendoza", () => {
    const { start, end } = periodRange("2026-12");
    expect(start.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(end.toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });
});

describe("liquidaciones (DB real)", () => {
  let businessId = "";
  beforeEach(async () => {
    sent.length = 0;
    await db.$executeRawUnsafe(`TRUNCATE "Statement","Notification","Payment","Booking","Customer","StaffService","WorkingHours","TimeOff","Staff","Service","Subscription","Membership","Business","user" CASCADE`);
    const owner = await db.user.create({ data: { id: "u1", name: "Dueño", email: "duenio@test.local" } });
    const b = await db.business.create({ data: { slug: "liq", name: "Barbería Liq", memberships: { create: { userId: owner.id } } } });
    businessId = b.id;
    await db.subscription.create({ data: { businessId, status: "TRIAL", priceArs: 20000, trialEndsAt: new Date("2026-10-01T00:00:00Z"), plan: "PER_BOOKING" } });
    const service = await db.service.create({ data: { businessId, name: "Corte", durationMinutes: 30, priceArs: 10000 } });
    const staff = await db.staff.create({ data: { businessId, name: "Juan" } });
    const customer = await db.customer.create({ data: { businessId, name: "C", phone: "+5492615550000" } });
    const mk = (i: number, data: object) =>
      db.booking.create({
        data: {
          businessId, staffId: staff.id, serviceId: service.id, customerId: customer.id, priceArs: 10000,
          startsAt: new Date(Date.UTC(2026, 10, 2 + i, 15)), endsAt: new Date(Date.UTC(2026, 10, 2 + i, 15, 30)),
          createdAt: new Date(Date.UTC(2026, 10, 1 + i, 15)), status: "CONFIRMED", source: "PUBLIC", ...data,
        },
      });
    await mk(0, {});
    await mk(1, { status: "COMPLETED" });
    await mk(2, { status: "NO_SHOW" });
    await mk(3, { status: "CANCELLED", cancelledBy: "customer" });
    await mk(4, { status: "CANCELLED", cancelledBy: "system:hold_expired" }); // seña no pagada: no es turno
    await mk(5, { source: "MANUAL" });
    await mk(6, { createdAt: new Date(Date.UTC(2026, 11, 2, 15)) }); // otro mes
    await db.notification.create({ data: { businessId, channel: "EMAIL", template: "booking_confirmed", to: "x@x", payload: {}, scheduledFor: new Date(), status: "SENT", sentAt: new Date(Date.UTC(2026, 10, 10)) } });
  });
  afterAll(async () => db.$disconnect());

  it("uso del mes: online, cancelados, manuales, emails, faltas", async () => {
    const u = (await usageFor([{ businessId, trialEndsAt: null }], PERIOD)).get(businessId)!;
    expect(u).toMatchObject({ online: 4, onlineCancelled: 1, billableOnline: 3, manual: 1, emails: 1, completed: 1, noShows: 1 });
  });

  it("generar → mandar → pagar: congela números, avisa por email y extiende la suscripción", async () => {
    const st = await generateStatement(businessId, PERIOD, new Date("2026-12-01T12:00:00Z"));
    expect(st.totalArs).toBe(900); // 3 turnos × $300
    expect(st.status).toBe("DRAFT");

    // Regenerar un borrador recalcula (mismo registro)
    const again = await generateStatement(businessId, PERIOD);
    expect(again.id).toBe(st.id);

    await sendStatement(st.id);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("duenio@test.local");
    expect(sent[0].text).toContain("$900");
    expect((await db.statement.findUniqueOrThrow({ where: { id: st.id } })).status).toBe("SENT");

    // Enviada: no se puede regenerar sin anular
    await expect(generateStatement(businessId, PERIOD)).rejects.toThrow("anulala");

    expect(await markStatementPaid(st.id, new Date("2026-12-05T12:00:00Z"))).toBe(true);
    expect(await markStatementPaid(st.id)).toBe(false); // idempotente
    const sub = await db.subscription.findUniqueOrThrow({ where: { businessId } });
    expect(sub.status).toBe("ACTIVE");
    expect(sub.currentPeriodEnd!.getTime()).toBeGreaterThan(new Date("2027-01-01").getTime());

    // Pagada no se anula
    await voidStatement(st.id);
    expect((await db.statement.findUniqueOrThrow({ where: { id: st.id } })).status).toBe("PAID");
  });

  it("anulada se puede regenerar; el link privado no sirve como link de turno", async () => {
    const st = await generateStatement(businessId, PERIOD);
    await sendStatement(st.id);
    await voidStatement(st.id);
    const re = await generateStatement(businessId, PERIOD);
    expect(re.status).toBe("DRAFT");

    const token = statementUrl(st.id).split("/").pop()!;
    expect(verifyStatementToken(token)).toBe(st.id);
    expect(verifyBookingToken(token)).not.toBe(st.id);
    expect(verifyStatementToken(createBookingToken(st.id))).toBeNull();
  });

  it("deshacer pago: vuelve a Enviada y la suscripción queda exactamente como estaba", async () => {
    await db.subscription.update({ where: { businessId }, data: { status: "ACTIVE", currentPeriodEnd: new Date("2026-12-20T03:00:00Z") } });
    const st = await generateStatement(businessId, PERIOD);
    await sendStatement(st.id);
    await markStatementPaid(st.id, new Date("2026-12-05T12:00:00Z"));
    expect((await db.subscription.findUniqueOrThrow({ where: { businessId } })).currentPeriodEnd!.toISOString().slice(0, 10)).toBe("2027-01-20");

    expect(await unmarkStatementPaid(st.id)).toBe(true);
    const back = await db.statement.findUniqueOrThrow({ where: { id: st.id } });
    expect(back.status).toBe("SENT");
    expect(back.paidAt).toBeNull();
    const sub = await db.subscription.findUniqueOrThrow({ where: { businessId } });
    expect(sub.status).toBe("ACTIVE");
    expect(sub.currentPeriodEnd!.toISOString()).toBe("2026-12-20T03:00:00.000Z");
    expect(await unmarkStatementPaid(st.id)).toBe(false); // ya no está pagada

    // Se puede volver a marcar
    expect(await markStatementPaid(st.id, new Date("2026-12-06T12:00:00Z"))).toBe(true);
  });

  it("deshacer pago desde la prueba: vuelve a prueba; si hubo otro pago después, solo resta un mes", async () => {
    const st = await generateStatement(businessId, PERIOD); // la suscripción está en TRIAL
    await markStatementPaid(st.id, new Date("2026-12-05T12:00:00Z"));
    await unmarkStatementPaid(st.id);
    const sub = await db.subscription.findUniqueOrThrow({ where: { businessId } });
    expect(sub.status).toBe("TRIAL");
    expect(sub.currentPeriodEnd).toBeNull();

    // Pago, después otro mes registrado a mano, y recién ahí se deshace el primero
    await markStatementPaid(st.id, new Date("2026-12-05T12:00:00Z"));
    const { markPaid } = await import("@/lib/admin");
    await markPaid(businessId, 1, new Date("2026-12-06T12:00:00Z"));
    const twoMonths = (await db.subscription.findUniqueOrThrow({ where: { businessId } })).currentPeriodEnd!;
    await unmarkStatementPaid(st.id);
    const after = (await db.subscription.findUniqueOrThrow({ where: { businessId } })).currentPeriodEnd!;
    const expected = new Date(twoMonths);
    expected.setMonth(expected.getMonth() - 1);
    expect(after.getTime()).toBe(expected.getTime());
  });
});
