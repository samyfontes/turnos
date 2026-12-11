import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";

const sent: { to: string; template: string; payload: Record<string, unknown> }[] = [];
vi.mock("@/lib/notifications/channels", () => ({
  channels: {
    EMAIL: { send: vi.fn(async (to: string, template: string, payload: Record<string, unknown>) => void sent.push({ to, template, payload })) },
    WHATSAPP: { send: vi.fn() },
  },
}));

const { createBooking, cancelBooking } = await import("@/lib/bookings");
const { dispatchDue } = await import("@/lib/notifications/dispatcher");
const { emailTemplates } = await import("@/lib/notifications/templates");
const { verifyUnsubscribeToken, verifyBookingToken } = await import("@/lib/signed-links");
const { localToUtc } = await import("@/lib/time");

const TZ = "America/Argentina/Mendoza";
const NOW = new Date("2026-12-10T12:00:00Z");
const LATER = new Date("2026-12-20T12:00:00Z"); // después de que vence todo lo programado

async function seed() {
  await db.$executeRawUnsafe(`TRUNCATE "Notification","Payment","Booking","Customer","StaffService","WorkingHours","TimeOff","Staff","Service","Subscription","Membership","Business","user" CASCADE`);
  const owner = await db.user.create({ data: { id: "u1", name: "Dueño", email: "duenio@test.local" } });
  const business = await db.business.create({ data: { slug: "prefs", name: "Barbería Prefs", memberships: { create: { userId: owner.id } } } });
  const service = await db.service.create({ data: { businessId: business.id, name: "Corte", durationMinutes: 30, priceArs: 8000 } });
  const staff = await db.staff.create({ data: { businessId: business.id, name: "Juan", services: { create: { serviceId: service.id } } } });
  return { business, service, staff };
}

const book = (s: Awaited<ReturnType<typeof seed>>, hour: number, phone = "2615550001") =>
  createBooking({
    businessId: s.business.id, serviceId: s.service.id, staffId: s.staff.id, source: "MANUAL", now: NOW,
    startsAt: localToUtc("2026-12-15", hour * 60, TZ), customer: { name: "Cliente", phone, email: `c${phone}@test.local` },
  });

describe("avisos por email: preferencias del negocio y baja del cliente", () => {
  let s: Awaited<ReturnType<typeof seed>>;
  beforeEach(async () => {
    sent.length = 0;
    s = await seed();
  });
  afterAll(async () => db.$disconnect());

  it("con todo prendido salen confirmación y recordatorio (con link de baja)", async () => {
    await book(s, 10);
    await dispatchDue(LATER);
    expect(sent.map((m) => m.template).sort()).toEqual(["booking_confirmed", "booking_reminder"]);
    const reminder = sent.find((m) => m.template === "booking_reminder")!;
    const html = emailTemplates.booking_reminder(reminder.payload as never).html;
    expect(html).toContain("No quiero recibir recordatorios");
    // El link de baja tiene su propio alcance: no sirve como link de turno
    const token = String(reminder.payload.unsubscribeUrl).split("/").pop()!;
    expect(verifyUnsubscribeToken(token)).toBeTruthy();
    expect(verifyBookingToken(token)).not.toBe(verifyUnsubscribeToken(token));
    // La confirmación no trae link de baja
    expect(emailTemplates.booking_confirmed(sent.find((m) => m.template === "booking_confirmed")!.payload as never).html).not.toContain("No quiero recibir");
  });

  it("apagar recordatorios frena también los ya programados; la confirmación sigue", async () => {
    await book(s, 10);
    await db.business.update({ where: { id: s.business.id }, data: { emailReminders: false } });
    const r = await dispatchDue(LATER);
    expect(sent.map((m) => m.template)).toEqual(["booking_confirmed"]);
    expect(r.skipped).toBe(1);
    const n = await db.notification.findFirstOrThrow({ where: { template: "booking_reminder" } });
    expect(n.status).toBe("CANCELLED");
    expect(n.lastError).toContain("apagó los recordatorios");
  });

  it("apagar confirmaciones", async () => {
    await db.business.update({ where: { id: s.business.id }, data: { emailConfirmations: false } });
    await book(s, 10);
    await dispatchDue(LATER);
    expect(sent.map((m) => m.template)).toEqual(["booking_reminder"]);
  });

  it("el cliente que se dio de baja no recibe recordatorios, pero sí el aviso de cancelación", async () => {
    const b = await book(s, 10);
    await db.customer.update({ where: { id: b.customerId }, data: { emailOptOutAt: NOW } });
    await cancelBooking({ bookingId: (await book(s, 11)).id, by: "business", now: NOW }); // mismo cliente
    await dispatchDue(LATER);
    const templates = sent.map((m) => m.template).sort();
    expect(templates).toContain("booking_cancelled");
    expect(templates).not.toContain("booking_reminder");
    // Otro cliente del mismo negocio sigue recibiendo
    sent.length = 0;
    await book(s, 12, "2615550002");
    await dispatchDue(LATER);
    expect(sent.map((m) => m.template)).toContain("booking_reminder");
  });

  it("los avisos que nunca se apagan siguen saliendo con todo apagado", async () => {
    await db.business.update({ where: { id: s.business.id }, data: { emailReminders: false, emailConfirmations: false, ownerEmailAlerts: false } });
    const b = await book(s, 10);
    await cancelBooking({ bookingId: b.id, by: "business", now: NOW });
    await dispatchDue(LATER);
    expect(sent.map((m) => m.template)).toEqual(["booking_cancelled"]);
  });
});
