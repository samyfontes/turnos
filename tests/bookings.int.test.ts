import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { BookingError, cancelBooking, confirmAttendance, createBooking, getDayAvailability, rescheduleBooking, setBookingOutcome, undoBookingOutcome, pendingOutcomes } from "@/lib/bookings";
import { statsFor } from "@/lib/customers";
import { createClosure, upcomingClosures } from "@/lib/closures";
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
    `TRUNCATE "BusinessClosure","Notification","Booking","Customer","StaffService","WorkingHours","TimeOff","Staff","Service","Subscription","Membership","Business","user" CASCADE`,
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
  it("mover un turno: cambia horario, avisa al cliente y reprograma el recordatorio", async () => {
    const base = { businessId: s.business.id, serviceId: s.service.id, source: "MANUAL" as const, now: NOW };
    const b = await createBooking({ ...base, staffId: s.juan.id, startsAt: at("10:00"), customer: customer(1) });
    await confirmAttendance(b.id, NOW);
    const moved = await rescheduleBooking({ bookingId: b.id, businessId: s.business.id, startsAt: at("11:00"), staffId: s.pedro.id, now: NOW });
    expect(moved.startsAt).toEqual(at("11:00"));
    expect(moved.endsAt).toEqual(at("11:30"));
    expect(moved.staffId).toBe(s.pedro.id);
    expect(moved.customerConfirmedAt).toBeNull(); // confirmó el horario viejo, no el nuevo

    const notes = await db.notification.findMany({ where: { bookingId: b.id }, orderBy: { createdAt: "asc" } });
    const reminders = notes.filter((n) => n.template === "booking_reminder");
    expect(reminders.map((r) => r.status)).toEqual(["CANCELLED", "PENDING"]);
    expect(reminders[1].scheduledFor).toEqual(new Date(at("11:00").getTime() - 24 * 3_600_000));
    const resched = notes.find((n) => n.template === "booking_rescheduled");
    expect(resched?.status).toBe("PENDING");
    expect((resched?.payload as { previousStartsAt: string }).previousStartsAt).toBe(at("10:00").toISOString());
  });

  it("mover a un horario ocupado falla sin tocar el turno; volver al horario original sí se puede", async () => {
    const base = { businessId: s.business.id, serviceId: s.service.id, source: "MANUAL" as const, now: NOW, staffId: s.juan.id };
    const a = await createBooking({ ...base, startsAt: at("10:00"), customer: customer(1) });
    await createBooking({ ...base, startsAt: at("11:00"), customer: customer(2) });
    await expect(rescheduleBooking({ bookingId: a.id, businessId: s.business.id, startsAt: at("11:15"), now: NOW })).rejects.toMatchObject({ code: "SLOT_TAKEN" });
    expect((await db.booking.findUniqueOrThrow({ where: { id: a.id } })).startsAt).toEqual(at("10:00"));
    // Correrse 15 min dentro de su propio horario no choca consigo mismo
    await expect(rescheduleBooking({ bookingId: a.id, businessId: s.business.id, startsAt: at("10:15"), now: NOW })).resolves.toBeTruthy();
    // Sin avisar al cliente
    const before = await db.notification.count({ where: { bookingId: a.id, template: "booking_rescheduled" } });
    await rescheduleBooking({ bookingId: a.id, businessId: s.business.id, startsAt: at("09:00"), notifyCustomer: false, now: NOW });
    expect(await db.notification.count({ where: { bookingId: a.id, template: "booking_rescheduled" } })).toBe(before);
  });

  it("no se mueven turnos de otro negocio, cancelados ni a horarios pasados", async () => {
    const base = { businessId: s.business.id, serviceId: s.service.id, source: "MANUAL" as const, now: NOW, staffId: s.juan.id };
    const a = await createBooking({ ...base, startsAt: at("10:00"), customer: customer(1) });
    await expect(rescheduleBooking({ bookingId: a.id, businessId: "otro", startsAt: at("11:00"), now: NOW })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(rescheduleBooking({ bookingId: a.id, businessId: s.business.id, startsAt: new Date(NOW.getTime() - 60_000), now: NOW })).rejects.toBeInstanceOf(BookingError);
    await cancelBooking({ bookingId: a.id, by: "business", now: NOW });
    await expect(rescheduleBooking({ bookingId: a.id, businessId: s.business.id, startsAt: at("11:00"), now: NOW })).rejects.toMatchObject({ code: "INVALID" });
  });

  it("estadísticas del cliente: visitas, gastado, faltas y próximo turno", async () => {
    const base = { businessId: s.business.id, serviceId: s.service.id, source: "MANUAL" as const, now: NOW, staffId: s.juan.id, customer: customer(1) };
    const v1 = await createBooking({ ...base, startsAt: at("09:00") });
    const v2 = await createBooking({ ...base, startsAt: at("09:30") });
    const ns = await createBooking({ ...base, startsAt: at("10:00") });
    const cx = await createBooking({ ...base, startsAt: at("10:30") });
    await createBooking({ ...base, startsAt: at("11:00") });
    const after = new Date(at("12:00").getTime() + 3_600_000); // los turnos ya empezaron
    await setBookingOutcome(v1.id, s.business.id, "COMPLETED", after);
    await setBookingOutcome(v2.id, s.business.id, "COMPLETED", after);
    await setBookingOutcome(ns.id, s.business.id, "NO_SHOW", after);
    await cancelBooking({ bookingId: cx.id, by: "business", now: NOW });
    const st = (await statsFor(s.business.id, [v1.customerId], NOW)).get(v1.customerId)!;
    expect(st).toMatchObject({ visits: 2, spentArs: 16000, noShows: 1, cancelled: 1 });
    expect(st.lastVisit).toEqual(at("09:30"));
    expect(st.next).toEqual(at("11:00"));
  });
  it("cierre del local: bloquea a todos los profesionales y avisa de turnos que quedaron adentro", async () => {
    const tz = TZ;
    const b = await createBooking({ businessId: s.business.id, serviceId: s.service.id, staffId: s.juan.id, startsAt: at("09:00"), source: "MANUAL", customer: customer(1), now: NOW });
    // Cierre parcial: desde las 10:00 hasta el fin del día
    await createClosure({ businessId: s.business.id, timezone: tz, from: DATE, to: DATE, fromTime: "10:00", now: NOW });
    const avail = await getDayAvailability({ businessId: s.business.id, serviceId: s.service.id, date: DATE, now: NOW });
    for (const a of avail) expect(a.slots.every((x) => x < at("10:00"))).toBe(true);
    expect(avail.find((a) => a.staffId === s.pedro.id)!.slots.length).toBeGreaterThan(0); // a la mañana sí

    // Día entero: nadie tiene horarios, y el turno de las 09:00 aparece como afectado
    await createClosure({ businessId: s.business.id, timezone: tz, from: DATE, to: DATE, reason: "Feriado", now: NOW });
    const all = await getDayAvailability({ businessId: s.business.id, serviceId: s.service.id, date: DATE, now: NOW });
    expect(all.every((a) => a.slots.length === 0)).toBe(true);
    await expect(createBooking({ businessId: s.business.id, serviceId: s.service.id, staffId: null, startsAt: at("11:00"), source: "PUBLIC", customer: customer(2), now: NOW })).rejects.toMatchObject({ code: "SLOT_TAKEN" });
    const list = await upcomingClosures(s.business.id, NOW);
    expect(list.find((c) => c.reason === "Feriado")!.bookings.map((x) => x.id)).toEqual([b.id]);
  });

  it("cierre: valida fechas", async () => {
    await expect(createClosure({ businessId: s.business.id, timezone: TZ, from: "2026-12-01", to: "2026-12-01", now: NOW })).rejects.toThrow("ya pasó");
    await expect(createClosure({ businessId: s.business.id, timezone: TZ, from: DATE, to: DATE, fromTime: "15:00", toTime: "10:00", now: NOW })).rejects.toThrow("terminar después");
  });

  it("vino / no vino: desde la hora de inicio (no antes), se puede deshacer, y el aviso cuenta los de días anteriores", async () => {
    const base = { businessId: s.business.id, serviceId: s.service.id, source: "MANUAL" as const, now: NOW, staffId: s.juan.id };
    const b = await createBooking({ ...base, startsAt: at("10:00"), customer: customer(1) });
    // 5 minutos antes de empezar: todavía no
    await expect(setBookingOutcome(b.id, s.business.id, "NO_SHOW", new Date(at("10:00").getTime() - 5 * 60_000))).rejects.toBeInstanceOf(BookingError);
    // 15 minutos después de empezar (antes de que termine): sí
    await setBookingOutcome(b.id, s.business.id, "NO_SHOW", new Date(at("10:00").getTime() + 15 * 60_000));
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("NO_SHOW");
    // Botón equivocado: se deshace y se marca bien
    await undoBookingOutcome(b.id, s.business.id);
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("CONFIRMED");
    await expect(undoBookingOutcome(b.id, s.business.id)).rejects.toBeInstanceOf(BookingError); // ya está confirmado
    await expect(undoBookingOutcome(b.id, "otro-negocio")).rejects.toBeInstanceOf(BookingError);

    // Aviso: al día siguiente, este turno (y otro) quedan sin marcar
    await createBooking({ ...base, startsAt: at("11:00"), customer: customer(2) });
    const nextDay = localToUtc("2026-12-15", 0, TZ);
    const p = await pendingOutcomes(s.business.id, nextDay);
    expect(p.count).toBe(2);
    expect(p.oldest).toEqual(at("10:00"));
    // Mismo día: no cuentan (se ven en la agenda de hoy)
    expect((await pendingOutcomes(s.business.id, localToUtc(DATE, 0, TZ))).count).toBe(0);
    // Más de 30 días atrás: tampoco (no molestamos con turnos viejísimos)
    expect((await pendingOutcomes(s.business.id, localToUtc("2027-02-01", 0, TZ))).count).toBe(0);
  });
});
