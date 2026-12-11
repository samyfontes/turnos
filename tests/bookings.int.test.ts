import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { BookingError, cancelBooking, createBooking, getDayAvailability } from "@/lib/bookings";
import { localToUtc } from "@/lib/time";

const TZ = "America/Argentina/Mendoza";
const DATE = "2026-12-14"; // lunes
const NOW = new Date("2026-12-10T12:00:00Z");
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return localToUtc(DATE, h * 60 + m, TZ);
};

async function seed() {
  await db.$executeRawUnsafe(
    `TRUNCATE "Notification","Booking","Customer","StaffService","WorkingHours","TimeOff","Staff","Service","Subscription","Membership","Business","user" CASCADE`,
  );
  const owner = await db.user.create({ data: { id: "u1", name: "Dueño", email: "duenio@test.local" } });
  const business = await db.business.create({
    data: { slug: "test", name: "Barbería Test", memberships: { create: { userId: owner.id } } },
  });
  const service = await db.service.create({
    data: { businessId: business.id, name: "Corte", durationMinutes: 30, priceArs: 8000 },
  });
  const mk = (name: string, sortOrder: number) =>
    db.staff.create({
      data: {
        businessId: business.id,
        name,
        sortOrder,
        services: { create: { serviceId: service.id } },
        workingHours: { create: { weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 } },
      },
    });
  const juan = await mk("Juan", 0);
  const pedro = await mk("Pedro", 1);
  return { business, service, juan, pedro };
}

const customer = (n: number) => ({ name: `Cliente ${n}`, phone: `261555000${n}`, email: `c${n}@test.local` });

describe("bookings (integración, DB real)", () => {
  let s: Awaited<ReturnType<typeof seed>>;
  beforeEach(async () => {
    s = await seed();
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  it("el constraint de la DB impide solapar turnos del mismo profesional", async () => {
    const base = { businessId: s.business.id, serviceId: s.service.id, source: "MANUAL" as const, now: NOW };
    await createBooking({ ...base, staffId: s.juan.id, startsAt: at("10:00"), customer: customer(1) });
    await expect(
      createBooking({ ...base, staffId: s.juan.id, startsAt: at("10:15"), customer: customer(2) }),
    ).rejects.toMatchObject({ code: "SLOT_TAKEN" });
    // Adyacente (10:30) sí entra: rango semiabierto
    await expect(
      createBooking({ ...base, staffId: s.juan.id, startsAt: at("10:30"), customer: customer(3) }),
    ).resolves.toBeTruthy();
  });

  it("reservas simultáneas al mismo horario: una gana, la otra cae en el siguiente profesional", async () => {
    const req = (n: number) =>
      createBooking({
        businessId: s.business.id,
        serviceId: s.service.id,
        staffId: null,
        startsAt: at("10:00"),
        customer: customer(n),
        source: "PUBLIC",
        now: NOW,
      });
    const results = await Promise.allSettled([req(1), req(2), req(3)]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const fail = results.filter((r) => r.status === "rejected");
    expect(ok).toHaveLength(2); // Juan y Pedro
    expect(fail).toHaveLength(1);
    expect((fail[0] as PromiseRejectedResult).reason).toBeInstanceOf(BookingError);
    const staffIds = ok.map((r) => (r as PromiseFulfilledResult<{ staffId: string }>).value.staffId).sort();
    expect(staffIds).toEqual([s.juan.id, s.pedro.id].sort());
  });

  it("la disponibilidad descuenta turnos tomados", async () => {
    await createBooking({
      businessId: s.business.id, serviceId: s.service.id, staffId: s.juan.id,
      startsAt: at("09:00"), customer: customer(1), source: "MANUAL", now: NOW,
    });
    const [juan] = await getDayAvailability({
      businessId: s.business.id, serviceId: s.service.id, date: DATE, staffId: s.juan.id, now: NOW,
    });
    expect(juan.slots.some((d) => d.getTime() === at("09:00").getTime())).toBe(false);
    expect(juan.slots.some((d) => d.getTime() === at("09:30").getTime())).toBe(true);
  });

  it("reserva pública fuera de horario se rechaza", async () => {
    await expect(
      createBooking({
        businessId: s.business.id, serviceId: s.service.id, staffId: s.juan.id,
        startsAt: at("13:00"), customer: customer(1), source: "PUBLIC", now: NOW,
      }),
    ).rejects.toMatchObject({ code: "SLOT_TAKEN" });
  });

  it("encola confirmación, recordatorio 24h y aviso al dueño", async () => {
    const b = await createBooking({
      businessId: s.business.id, serviceId: s.service.id, staffId: s.juan.id,
      startsAt: at("10:00"), customer: customer(1), source: "PUBLIC", now: NOW,
    });
    const notes = await db.notification.findMany({ where: { bookingId: b.id }, orderBy: { template: "asc" } });
    expect(notes.map((n) => n.template)).toEqual(["booking_confirmed", "booking_reminder", "owner_new_booking"]);
    const reminder = notes.find((n) => n.template === "booking_reminder")!;
    expect(reminder.scheduledFor.getTime()).toBe(at("10:00").getTime() - 24 * 3_600_000);
    expect(b.customer.phone).toBe("+5492615550001");
  });

  it("cancelar libera el horario y anula el recordatorio", async () => {
    const b = await createBooking({
      businessId: s.business.id, serviceId: s.service.id, staffId: s.juan.id,
      startsAt: at("10:00"), customer: customer(1), source: "PUBLIC", now: NOW,
    });
    await cancelBooking({ bookingId: b.id, by: "customer", now: NOW });
    const reminder = await db.notification.findFirst({ where: { bookingId: b.id, template: "booking_reminder" } });
    expect(reminder?.status).toBe("CANCELLED");
    const owner = await db.notification.findFirst({ where: { bookingId: b.id, template: "owner_booking_cancelled" } });
    expect(owner?.status).toBe("PENDING");
    // El mismo horario se puede volver a tomar
    await expect(
      createBooking({
        businessId: s.business.id, serviceId: s.service.id, staffId: s.juan.id,
        startsAt: at("10:00"), customer: customer(2), source: "PUBLIC", now: NOW,
      }),
    ).resolves.toBeTruthy();
  });

  it("el cliente no puede cancelar sobre la hora", async () => {
    const b = await createBooking({
      businessId: s.business.id, serviceId: s.service.id, staffId: s.juan.id,
      startsAt: at("10:00"), customer: customer(1), source: "MANUAL", now: NOW,
    });
    await expect(
      cancelBooking({ bookingId: b.id, by: "customer", now: at("08:00") }),
    ).rejects.toMatchObject({ code: "TOO_LATE" });
  });
});
