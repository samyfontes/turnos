import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { cancelBusiness, extendTrial, getAdminOverview, isAdminEmail, markPaid, pauseBusiness, reactivateBusiness } from "@/lib/admin";
import { billingState, publicBooking } from "@/lib/billing";

const NOW = new Date("2026-12-10T12:00:00Z");
const DAY = 86_400_000;

async function biz(slug: string, opts: { trialDaysLeft?: number; createdDaysAgo?: number; setup?: boolean } = {}) {
  const b = await db.business.create({
    data: {
      slug,
      name: slug,
      createdAt: new Date(NOW.getTime() - (opts.createdDaysAgo ?? 30) * DAY),
      subscription: { create: { priceArs: 20000, trialEndsAt: new Date(NOW.getTime() + (opts.trialDaysLeft ?? 10) * DAY) } },
    },
  });
  if (opts.setup !== false) {
    const svc = await db.service.create({ data: { businessId: b.id, name: "Corte", durationMinutes: 30, priceArs: 1000 } });
    await db.staff.create({
      data: { businessId: b.id, name: "X", services: { create: { serviceId: svc.id } }, workingHours: { create: { weekday: 1, startMinute: 540, endMinute: 720 } } },
    });
  }
  return b;
}

describe("admin", () => {
  beforeEach(async () => {
    await db.$executeRawUnsafe(`TRUNCATE "Payment","MercadoPagoAccount","Notification","Booking","Customer","StaffService","WorkingHours","TimeOff","Staff","Service","Subscription","Membership","Business","user" CASCADE`);
  });
  afterAll(async () => db.$disconnect());

  it("ADMIN_EMAILS: lista separada por comas, sin importar mayúsculas", () => {
    process.env.ADMIN_EMAILS = " yo@mail.com , Otro@Mail.com";
    expect(isAdminEmail("YO@mail.com")).toBe(true);
    expect(isAdminEmail("otro@mail.com")).toBe(true);
    expect(isAdminEmail("cliente@mail.com")).toBe(false);
    expect(isAdminEmail(null)).toBe(false);
    process.env.ADMIN_EMAILS = "";
    expect(isAdminEmail("yo@mail.com")).toBe(false);
  });

  it("registrar pago: activa y suma meses desde el fin de la prueba; dos pagos seguidos se acumulan", async () => {
    const b = await biz("a"); // le quedan 10 días de prueba (hasta el 20/12)
    await markPaid(b.id, 1, NOW);
    let sub = await db.subscription.findUniqueOrThrow({ where: { businessId: b.id } });
    expect(sub.status).toBe("ACTIVE");
    expect(sub.currentPeriodEnd!.toISOString().slice(0, 10)).toBe("2027-01-20");
    await markPaid(b.id, 1, NOW);
    sub = await db.subscription.findUniqueOrThrow({ where: { businessId: b.id } });
    expect(sub.currentPeriodEnd!.toISOString().slice(0, 10)).toBe("2027-02-20");
    expect(billingState(sub, new Date("2027-03-01"))).toBe("PAST_DUE");
  });

  it("extender prueba: desde el vencimiento, o desde hoy si ya venció", async () => {
    const vigente = await biz("v", { trialDaysLeft: 2 });
    const vencida = await biz("x", { trialDaysLeft: -5 });
    await extendTrial(vigente.id, 7, NOW);
    await extendTrial(vencida.id, 7, NOW);
    const s1 = await db.subscription.findUniqueOrThrow({ where: { businessId: vigente.id } });
    const s2 = await db.subscription.findUniqueOrThrow({ where: { businessId: vencida.id } });
    expect(Math.round((s1.trialEndsAt.getTime() - NOW.getTime()) / DAY)).toBe(9);
    expect(Math.round((s2.trialEndsAt.getTime() - NOW.getTime()) / DAY)).toBe(7);
  });

  it("overview: estados, salud y orden por urgencia", async () => {
    await biz("tranquilo", { trialDaysLeft: 10 });
    await biz("por-vencer", { trialDaysLeft: 2 });
    await biz("sin-config", { setup: false, createdDaysAgo: 1 });
    const pago = await biz("pago");
    await markPaid(pago.id, 1, NOW);

    const { rows, totals } = await getAdminOverview(NOW);
    expect(rows[0].slug).toBe("por-vencer"); // lo más urgente arriba
    const by = Object.fromEntries(rows.map((r) => [r.slug, r]));
    expect(by["sin-config"].health).toBe("SETUP");
    expect(by["sin-config"].missing).toEqual(expect.arrayContaining(["servicios", "horarios", "WhatsApp", "logo"]));
    expect(by["tranquilo"].health).toBe("COLD");
    expect(by["pago"].billing).toBe("ACTIVE");
    expect(totals).toMatchObject({ businesses: 4, trial: 3, paying: 1, mrrArs: 20000 });
  });
  it("pagar durante la prueba no le come los días que le quedan", async () => {
    const now = new Date("2026-12-11T12:00:00Z");
    const owner = await db.user.create({ data: { id: "u-trial", name: "T", email: "trial@test.local" } });
    const b = await db.business.create({ data: { slug: "trial-pay", name: "T", memberships: { create: { userId: owner.id } } } });
    await db.subscription.create({ data: { businessId: b.id, status: "TRIAL", priceArs: 20000, trialEndsAt: new Date("2026-12-24T12:00:00Z") } });
    const sub = await markPaid(b.id, 1, now);
    expect(sub.status).toBe("ACTIVE");
    expect(sub.currentPeriodEnd!.toISOString().slice(0, 10)).toBe("2027-01-24");
  });

  it("pausar ya: corta la página aunque esté en prueba; reactivar o pagar la reabre", async () => {
    const b = await biz("pausa");
    const sub = () => db.subscription.findUniqueOrThrow({ where: { businessId: b.id } });
    expect(publicBooking(await sub(), NOW).open).toBe(true);
    await pauseBusiness(b.id, NOW);
    expect(publicBooking(await sub(), NOW).open).toBe(false);
    expect(billingState(await sub(), NOW)).toBe("TRIAL"); // sigue en prueba: solo se pausó la página
    await reactivateBusiness(b.id);
    expect(publicBooking(await sub(), NOW).open).toBe(true);
    await pauseBusiness(b.id, NOW);
    await markPaid(b.id, 1, NOW);
    expect(publicBooking(await sub(), NOW).open).toBe(true);
  });

  it("dar de baja: pausa ya y queda como baja; reactivar vuelve al estado por fechas", async () => {
    const enPrueba = await biz("baja-prueba");
    await cancelBusiness(enPrueba.id);
    let s = await db.subscription.findUniqueOrThrow({ where: { businessId: enPrueba.id } });
    expect(billingState(s, NOW)).toBe("CANCELLED");
    expect(publicBooking(s, NOW).open).toBe(false);
    await reactivateBusiness(enPrueba.id);
    s = await db.subscription.findUniqueOrThrow({ where: { businessId: enPrueba.id } });
    expect(billingState(s, NOW)).toBe("TRIAL");
    expect(publicBooking(s, NOW).open).toBe(true);

    const pagaba = await biz("baja-pagaba");
    await markPaid(pagaba.id, 1, NOW);
    await cancelBusiness(pagaba.id);
    await reactivateBusiness(pagaba.id);
    s = await db.subscription.findUniqueOrThrow({ where: { businessId: pagaba.id } });
    expect(billingState(s, NOW)).toBe("ACTIVE");
  });
});
