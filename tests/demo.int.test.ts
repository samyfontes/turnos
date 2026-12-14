import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { DEMO_BUSINESSES, DEMO_SLUGS, maybeResetDemo, resetDemo } from "@/lib/demo";
import { getAdminOverview } from "@/lib/admin";

const NOW = new Date("2026-12-10T15:00:00Z"); // jueves 12:00 en Mendoza

describe("negocios de demo", () => {
  beforeEach(async () => {
    await db.$executeRawUnsafe(
      `TRUNCATE "Notification","Booking","Customer","StaffService","WorkingHours","Staff","Service","Subscription","Membership","Business","account","user" CASCADE`,
    );
    for (const s of DEMO_BUSINESSES) await db.user.create({ data: { id: s.slug, name: s.ownerName, email: s.ownerEmail, emailVerified: true } });
  });
  afterAll(async () => db.$disconnect());

  it("crea la barbería y la estética, con dueño, turnos alrededor de hoy y sin nada que se mande", async () => {
    const n = await resetDemo(db, NOW);
    expect(n).toBeGreaterThan(300);
    const businesses = await db.business.findMany({
      where: { slug: { in: DEMO_SLUGS } },
      include: { memberships: true, subscription: true, _count: { select: { staff: true, services: true } } },
    });
    expect(businesses).toHaveLength(2);
    for (const b of businesses) {
      expect(b.memberships).toHaveLength(1); // el dueño puede entrar
      expect(b.subscription).toBeNull(); // no aparece en Facturación
      expect(b.ownerEmailAlerts).toBe(false);
      expect(b._count.staff).toBe(3);
    }
    expect(await db.customer.count({ where: { email: { not: null } } })).toBe(0);
    expect(await db.notification.count()).toBe(0);
    // Hay turnos pasados atendidos y turnos futuros confirmados
    expect(await db.booking.count({ where: { startsAt: { lt: NOW }, status: "COMPLETED" } })).toBeGreaterThan(0);
    expect(await db.booking.count({ where: { startsAt: { gt: NOW }, status: "CONFIRMED" } })).toBeGreaterThan(0);
    // Nada en el futuro figura como atendido, y nada se canceló "en el futuro"
    expect(await db.booking.count({ where: { startsAt: { gt: NOW }, status: { in: ["COMPLETED", "NO_SHOW"] } } })).toBe(0);
    expect(await db.booking.count({ where: { cancelledAt: { gt: NOW } } })).toBe(0);
    // Un cliente no tiene dos turnos el mismo día
    const dup = await db.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*) n FROM (SELECT "customerId", ("startsAt" AT TIME ZONE 'America/Argentina/Mendoza')::date FROM "Booking" GROUP BY 1, 2 HAVING count(*) > 1) x`,
    );
    expect(Number(dup[0].n)).toBe(0);
  });

  it("no aparece en el tablero del admin", async () => {
    await resetDemo(db, NOW);
    const { rows, totals } = await getAdminOverview(NOW);
    expect(rows).toHaveLength(0);
    expect(totals.public7d).toBe(0);
  });

  it("el cron la regenera una vez por día, de madrugada, y solo si existe", async () => {
    const madrugada = new Date("2026-12-11T08:00:00Z"); // 05:00 en Mendoza
    expect(await maybeResetDemo(db, madrugada)).toBeNull(); // no existe todavía
    await resetDemo(db, NOW);
    expect(await maybeResetDemo(db, new Date("2026-12-11T15:00:00Z"))).toBeNull(); // mediodía: no
    const n = await maybeResetDemo(db, madrugada);
    expect(n).toBeGreaterThan(0);
    expect(await maybeResetDemo(db, new Date(madrugada.getTime() + 15 * 60_000))).toBeNull(); // ya se hizo hoy
    expect(await db.business.count({ where: { slug: { in: DEMO_SLUGS } } })).toBe(2);
  });

  it("en el sitio de demo: los servicios piden seña y cada noche se borra lo creado probando", async () => {
    process.env.DEMO_MODE = "1";
    try {
      await resetDemo(db, NOW);
      expect(await db.service.count({ where: { depositArs: { gt: 0 } } })).toBeGreaterThan(0);
      await db.user.create({ data: { id: "visita", name: "Visita", email: "visita@test.local" } });
      await db.business.create({ data: { slug: "armada-en-vivo", name: "Armada en vivo", memberships: { create: { userId: "visita" } } } });
      await maybeResetDemo(db, new Date("2026-12-11T08:00:00Z"));
      expect(await db.business.count()).toBe(2);
      expect(await db.user.count({ where: { email: "visita@test.local" } })).toBe(0);
      expect(await db.user.count()).toBe(2); // los dueños de la demo quedan
    } finally {
      delete process.env.DEMO_MODE;
    }
  });

  it("fuera del sitio de demo no hay seña ni se borra nada más", async () => {
    await resetDemo(db, NOW);
    expect(await db.service.count({ where: { depositArs: { gt: 0 } } })).toBe(0);
    await db.business.create({ data: { slug: "cliente-real", name: "Cliente real" } });
    await maybeResetDemo(db, new Date("2026-12-11T08:00:00Z"));
    expect(await db.business.count({ where: { slug: "cliente-real" } })).toBe(1);
  });
});
