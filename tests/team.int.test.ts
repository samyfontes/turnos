import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createBooking } from "@/lib/bookings";
import { searchCustomers, statsFor } from "@/lib/customers";
import { acceptPendingInvite, ALL, bookingWhere, canUseStaff, inviteStaff, revokeStaffAccess, scopeFor, TeamError } from "@/lib/team";
import { localToUtc } from "@/lib/time";

const TZ = "America/Argentina/Mendoza";
const NOW = new Date("2026-12-10T12:00:00Z");

async function seed() {
  await db.$executeRawUnsafe(
    `TRUNCATE "StaffInvite","Notification","Booking","Customer","StaffService","WorkingHours","TimeOff","Staff","Service","Subscription","Membership","Business","user" CASCADE`,
  );
  const owner = await db.user.create({ data: { id: "owner", name: "Dueño", email: "duenio@test.local" } });
  const business = await db.business.create({ data: { slug: "equipo", name: "Barbería Equipo", memberships: { create: { userId: owner.id } } } });
  const service = await db.service.create({ data: { businessId: business.id, name: "Corte", durationMinutes: 30, priceArs: 8000 } });
  const mk = (name: string, userId?: string) =>
    db.staff.create({ data: { businessId: business.id, name, userId, services: { create: { serviceId: service.id } } } });
  return { owner, business, service, ownerStaff: await mk("Dueño", owner.id), juan: await mk("Juan"), pedro: await mk("Pedro") };
}

describe("acceso de los barberos", () => {
  let s: Awaited<ReturnType<typeof seed>>;
  beforeEach(async () => {
    s = await seed();
  });
  afterAll(async () => db.$disconnect());

  it("invitar → entra con ese email → queda como barbero vinculado a su ficha", async () => {
    await inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: " Juan@Test.local ", now: NOW });
    const juanUser = await db.user.create({ data: { id: "juan", name: "Juan", email: "juan@test.local", emailVerified: true } });
    expect(await acceptPendingInvite(juanUser, NOW)).toBe(true);
    const m = await db.membership.findFirstOrThrow({ where: { userId: juanUser.id } });
    expect(m).toMatchObject({ businessId: s.business.id, role: "STAFF" });
    expect((await db.staff.findUniqueOrThrow({ where: { id: s.juan.id } })).userId).toBe(juanUser.id);
    // Ya usada: no se acepta de nuevo
    expect(await acceptPendingInvite(juanUser, NOW)).toBe(false);
    // Ya tiene acceso: no se puede reinvitar
    await expect(inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: "otro@test.local" })).rejects.toBeInstanceOf(TeamError);
  });

  it("solo el email invitado, y antes de que venza", async () => {
    await inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: "juan@test.local", now: NOW });
    const intruso = await db.user.create({ data: { id: "x", name: "X", email: "intruso@test.local", emailVerified: true } });
    expect(await acceptPendingInvite(intruso, NOW)).toBe(false);
    const juan = await db.user.create({ data: { id: "juan", name: "Juan", email: "juan@test.local", emailVerified: true } });
    expect(await acceptPendingInvite(juan, new Date(NOW.getTime() + 8 * 86_400_000))).toBe(false); // venció (7 días)
    expect(await db.membership.count({ where: { userId: { in: [intruso.id, juan.id] } } })).toBe(0);
  });

  it("con contraseña y el email sin verificar no se suma (alguien podría usar el email del invitado)", async () => {
    await inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: "juan@test.local", now: NOW });
    const impostor = await db.user.create({ data: { id: "imp", name: "", email: "juan@test.local", emailVerified: false } });
    expect(await acceptPendingInvite(impostor, NOW)).toBe(false);
    expect(await db.membership.count({ where: { userId: impostor.id } })).toBe(0);
    // Cuando confirma el email con el código, ahí sí
    expect(await acceptPendingInvite({ ...impostor, emailVerified: true }, NOW)).toBe(true);
  });

  it("no invita un email que ya usa la app en otro negocio, ni el mismo email para dos barberos", async () => {
    const other = await db.user.create({ data: { id: "o2", name: "Otro", email: "otro@test.local" } });
    await db.business.create({ data: { slug: "otra", name: "Otra", memberships: { create: { userId: other.id } } } });
    await expect(inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: "otro@test.local" })).rejects.toThrow(/otro negocio/);
    await expect(inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: "duenio@test.local" })).rejects.toThrow(/ya tiene acceso/);
    await inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: "j@test.local", now: NOW });
    await expect(inviteStaff({ businessId: s.business.id, staffId: s.pedro.id, email: "j@test.local", now: NOW })).rejects.toThrow(/Juan/);
    // Reinvitar a Juan con otro email reemplaza la invitación anterior
    await inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: "j2@test.local", now: NOW });
    expect(await db.staffInvite.findMany({ where: { staffId: s.juan.id }, select: { email: true } })).toEqual([{ email: "j2@test.local" }]);
  });

  it("quitar acceso: deja de ser del equipo, la ficha y los turnos quedan; al dueño no se le puede quitar", async () => {
    await inviteStaff({ businessId: s.business.id, staffId: s.juan.id, email: "juan@test.local", now: NOW });
    const juan = await db.user.create({ data: { id: "juan", name: "Juan", email: "juan@test.local", emailVerified: true } });
    await acceptPendingInvite(juan, NOW);
    await revokeStaffAccess(s.business.id, s.juan.id);
    expect(await db.membership.count({ where: { userId: juan.id } })).toBe(0);
    const st = await db.staff.findUniqueOrThrow({ where: { id: s.juan.id } });
    expect(st.userId).toBeNull();
    expect(st.active).toBe(true);
    await expect(revokeStaffAccess(s.business.id, s.ownerStaff.id)).rejects.toThrow(/dueño/);
    await expect(revokeStaffAccess("otro-negocio", s.juan.id)).rejects.toBeInstanceOf(TeamError);
  });

  it("alcance: el barbero ve solo sus turnos y sus clientes, salvo que el dueño habilite ver todo", async () => {
    expect(scopeFor("OWNER", s.ownerStaff.id, false)).toEqual(ALL);
    expect(scopeFor("STAFF", s.juan.id, true)).toEqual(ALL);
    const juanScope = scopeFor("STAFF", s.juan.id, false);
    expect(juanScope).toEqual({ staffId: s.juan.id });
    expect(scopeFor("STAFF", null, false).staffId).toBeTruthy(); // sin ficha no ve nada
    expect(canUseStaff(juanScope, s.pedro.id)).toBe(false);
    expect(canUseStaff(ALL, s.pedro.id)).toBe(true);

    const book = (staffId: string, h: number, phone: string, name: string) =>
      createBooking({
        businessId: s.business.id, serviceId: s.service.id, staffId, source: "MANUAL", now: NOW,
        startsAt: localToUtc("2026-12-15", h * 60, TZ), customer: { name, phone },
      });
    const a = await book(s.juan.id, 10, "2615550001", "Ana");
    await book(s.pedro.id, 10, "2615550002", "Beto");
    await book(s.pedro.id, 11, "2615550001", "Ana"); // Ana también va con Pedro

    expect(await db.booking.count({ where: { businessId: s.business.id, ...bookingWhere(juanScope) } })).toBe(1);
    expect((await searchCustomers(s.business.id, "", 50, juanScope)).map((c) => c.name)).toEqual(["Ana"]);
    expect((await searchCustomers(s.business.id, "Beto", 50, juanScope))).toHaveLength(0);
    expect((await searchCustomers(s.business.id, "", 50)).length).toBe(2);
    // En la ficha de Ana, Juan ve solo su próximo turno con él, no el de Pedro
    const mine = (await statsFor(s.business.id, [a.customerId], NOW, juanScope)).get(a.customerId)!;
    expect(mine.next).toEqual(localToUtc("2026-12-15", 600, TZ));
    const all = await db.booking.count({ where: { customerId: a.customerId, ...bookingWhere(juanScope) } });
    expect(all).toBe(1);
  });
});
