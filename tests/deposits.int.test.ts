import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { cancelBooking, createBooking, releaseExpiredHolds } from "@/lib/bookings";
import { saveAccount } from "@/lib/mercadopago/accounts";
import { applyMpPayment, processRefunds, reconcileHeldDeposits, startDepositCheckout } from "@/lib/mercadopago/deposits";
import type { MpPayment } from "@/lib/mercadopago/api";
import { localToUtc } from "@/lib/time";

const TZ = "America/Argentina/Mendoza";
const NOW = new Date("2026-12-10T12:00:00Z");
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return localToUtc("2026-12-14", h * 60 + m, TZ);
};
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);

/** Mercado Pago falso: guarda preferencias, pagos y devoluciones. */
function fakeMp() {
  const state = {
    preferences: [] as { token: string; body: Record<string, unknown> }[],
    payments: new Map<string, MpPayment>(),
    refunds: [] as string[],
    failRefunds: false,
  };
  const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const token = String((init?.headers as Record<string, string>)?.Authorization ?? "").replace("Bearer ", "");
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    if (url.pathname === "/users/me") return json(200, { id: 777, nickname: "BARBERIA_TEST" });
    if (url.pathname === "/checkout/preferences" && init?.method === "POST") {
      const id = `pref-${state.preferences.length + 1}`;
      state.preferences.push({ token, body: JSON.parse(String(init.body)) });
      return json(201, { id, init_point: `https://mp.test/checkout/${id}` });
    }
    if (url.pathname === "/v1/payments/search") {
      const ref = url.searchParams.get("external_reference");
      return json(200, { results: [...state.payments.values()].filter((p) => p.external_reference === ref) });
    }
    const refund = url.pathname.match(/^\/v1\/payments\/(\d+)\/refunds$/);
    if (refund) {
      if (state.failRefunds) return json(500, { message: "boom" });
      state.refunds.push(refund[1]);
      return json(201, { id: 1, status: "approved" });
    }
    const pay = url.pathname.match(/^\/v1\/payments\/(\d+)$/);
    if (pay) {
      const p = state.payments.get(pay[1]);
      return p ? json(200, p) : json(404, { message: "not found" });
    }
    return json(404, { message: `no mock for ${url.pathname}` });
  });
  vi.stubGlobal("fetch", fetchMock);
  return state;
}

async function seed({ connected = true } = {}) {
  await db.$executeRawUnsafe(`TRUNCATE "Payment","MercadoPagoAccount","Notification","Booking","Customer","StaffService","WorkingHours","TimeOff","Staff","Service","Subscription","Membership","Business","user" CASCADE`);
  const owner = await db.user.create({ data: { id: "u1", name: "Dueño", email: "duenio@test.local" } });
  const business = await db.business.create({
    data: { slug: "test", name: "Barbería Test", memberships: { create: { userId: owner.id } } },
  });
  const service = await db.service.create({
    data: { businessId: business.id, name: "Corte", durationMinutes: 30, priceArs: 10000, depositArs: 3000 },
  });
  const juan = await db.staff.create({
    data: {
      businessId: business.id,
      name: "Juan",
      services: { create: { serviceId: service.id } },
      workingHours: { create: { weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 } },
    },
  });
  if (connected) await saveAccount(business.id, { access_token: "SELLER-TOKEN", user_id: 777 }, NOW);
  return { business, service, juan };
}

const book = (s: Awaited<ReturnType<typeof seed>>, n = 1, now = NOW) =>
  createBooking({
    businessId: s.business.id,
    serviceId: s.service.id,
    staffId: s.juan.id,
    startsAt: at("10:00"),
    customer: { name: `Cliente ${n}`, phone: `261555000${n}`, email: `c${n}@test.local` },
    source: "PUBLIC",
    now,
  });

const approved = (id: string, bookingId: string, amount = 3000): MpPayment => ({
  id: Number(id),
  status: "approved",
  status_detail: "accredited",
  external_reference: bookingId,
  transaction_amount: amount,
  currency_id: "ARS",
});

const templates = async (bookingId: string) =>
  (await db.notification.findMany({ where: { bookingId, status: "PENDING" }, orderBy: { template: "asc" } })).map((n) => n.template);

describe("señas con Mercado Pago (integración)", () => {
  let mp: ReturnType<typeof fakeMp>;
  beforeEach(() => {
    mp = fakeMp();
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => db.$disconnect());

  it("sin Mercado Pago conectado, el servicio con seña se reserva directo (sin HOLD)", async () => {
    const s = await seed({ connected: false });
    const b = await book(s);
    expect(b.status).toBe("CONFIRMED");
    expect(b.depositArs).toBe(0);
  });

  it("con seña: HOLD sin avisos → preferencia en la cuenta del negocio → pago aprobado confirma y avisa", async () => {
    const s = await seed();
    const b = await book(s);
    expect(b.status).toBe("HOLD");
    expect(b.depositArs).toBe(3000);
    expect(b.holdExpiresAt).toEqual(minutes(15));
    expect(await templates(b.id)).toEqual([]); // nada hasta que pague

    const url = await startDepositCheckout(b.id, NOW);
    expect(url).toBe("https://mp.test/checkout/pref-1");
    const pref = mp.preferences[0];
    expect(pref.token).toBe("SELLER-TOKEN"); // cobra el negocio, no TurnOS
    expect(pref.body.external_reference).toBe(b.id);
    expect(pref.body.expiration_date_to).toBe(minutes(15).toISOString());
    expect(pref.body).not.toHaveProperty("notification_url"); // APP_URL http → sin webhook
    // Reintentar no crea otra preferencia
    expect(await startDepositCheckout(b.id, NOW)).toBe(url);
    expect(mp.preferences).toHaveLength(1);

    expect(await applyMpPayment(s.business.id, approved("111", b.id), minutes(3))).toBe("CONFIRMED");
    const after = await db.booking.findUniqueOrThrow({ where: { id: b.id }, include: { payments: true } });
    expect(after.status).toBe("CONFIRMED");
    expect(after.holdExpiresAt).toBeNull();
    expect(after.payments).toMatchObject([{ status: "APPROVED", mpPaymentId: "111", amountArs: 3000, mpPreferenceId: "pref-1" }]);
    expect(await templates(b.id)).toEqual(["booking_confirmed", "booking_reminder", "owner_new_booking"]);
  });

  it("es idempotente: webhook + vuelta + cron con el mismo pago no duplican nada", async () => {
    const s = await seed();
    const b = await book(s);
    await startDepositCheckout(b.id, NOW);
    const p = approved("111", b.id);
    const results = await Promise.all([1, 2, 3].map(() => applyMpPayment(s.business.id, p, minutes(3))));
    expect(results.filter((r) => r === "CONFIRMED")).toHaveLength(1);
    expect(await db.payment.count()).toBe(1);
    expect(await db.notification.count({ where: { bookingId: b.id, template: "booking_confirmed" } })).toBe(1);
    expect(mp.refunds).toEqual([]);
  });

  it("rechazado: queda en HOLD y se puede reintentar; otro pago aprobado confirma", async () => {
    const s = await seed();
    const b = await book(s);
    await startDepositCheckout(b.id, NOW);
    expect(await applyMpPayment(s.business.id, { ...approved("111", b.id), status: "rejected", status_detail: "cc_rejected_insufficient_amount" }, minutes(2))).toBe("RECORDED");
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("HOLD");
    expect(await applyMpPayment(s.business.id, approved("222", b.id), minutes(4))).toBe("CONFIRMED");
    const pays = await db.payment.findMany({ where: { bookingId: b.id }, orderBy: { createdAt: "asc" } });
    expect(pays.map((p) => [p.mpPaymentId, p.status])).toEqual([["111", "REJECTED"], ["222", "APPROVED"]]);
  });

  it("monto menor a la seña, o pago de otro negocio: no confirma", async () => {
    const s = await seed();
    const b = await book(s);
    expect(await applyMpPayment("otro-negocio", approved("111", b.id), minutes(2))).toBe("IGNORED");
    expect(await applyMpPayment(s.business.id, approved("112", b.id, 100), minutes(2))).toBe("REFUND");
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("HOLD");
    expect(mp.refunds).toEqual(["112"]);
  });

  it("pagó tarde pero el horario sigue libre: recupera el turno", async () => {
    const s = await seed();
    const b = await book(s);
    await releaseExpiredHolds(minutes(16));
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("CANCELLED");
    expect(await applyMpPayment(s.business.id, approved("111", b.id), minutes(20))).toBe("CONFIRMED");
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("CONFIRMED");
    expect(mp.refunds).toEqual([]);
  });

  it("pagó tarde y el horario ya lo tomó otro: devuelve la seña y avisa", async () => {
    const s = await seed();
    const b = await book(s, 1);
    const other = await book(s, 2, minutes(16)); // el HOLD de b venció; otro cliente toma el horario
    expect(other.status).toBe("HOLD");
    expect(await applyMpPayment(s.business.id, approved("111", b.id), minutes(20))).toBe("REFUND");
    expect(mp.refunds).toEqual(["111"]);
    const pay = await db.payment.findUniqueOrThrow({ where: { mpPaymentId: "111" } });
    expect(pay).toMatchObject({ status: "REFUNDED", refundReason: "slot_lost" });
    expect(await templates(b.id)).toEqual(["deposit_refunded"]);
    expect((await db.booking.findUniqueOrThrow({ where: { id: other.id } })).status).toBe("HOLD"); // al otro no lo toca
  });

  it("cron: si se perdió el webhook, encuentra el pago antes de liberar el HOLD", async () => {
    const s = await seed();
    const b = await book(s);
    await startDepositCheckout(b.id, NOW);
    mp.payments.set("111", approved("111", b.id));
    expect(await reconcileHeldDeposits(minutes(16))).toBe(1);
    expect(await releaseExpiredHolds(minutes(16))).toBe(0);
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("CONFIRMED");
  });

  it("cancelar un turno con seña la devuelve; si la API falla, el cron reintenta", async () => {
    const s = await seed();
    const b = await book(s);
    await startDepositCheckout(b.id, NOW);
    await applyMpPayment(s.business.id, approved("111", b.id), minutes(2));

    mp.failRefunds = true;
    await cancelBooking({ bookingId: b.id, by: "customer", now: minutes(10) });
    expect(await processRefunds({ bookingId: b.id, now: minutes(10) })).toBe(0);
    expect(await db.payment.findUniqueOrThrow({ where: { mpPaymentId: "111" } })).toMatchObject({ status: "APPROVED", refundReason: "customer_cancelled" });

    mp.failRefunds = false;
    expect(await processRefunds({ now: minutes(15) })).toBe(1);
    expect(mp.refunds).toEqual(["111"]);
    expect(await db.payment.findUniqueOrThrow({ where: { mpPaymentId: "111" } })).toMatchObject({ status: "REFUNDED", lastError: null });
    expect(await processRefunds({ now: minutes(20) })).toBe(0); // no devuelve dos veces
  });

  it("los tokens del negocio se guardan cifrados", async () => {
    const s = await seed();
    const acc = await db.mercadoPagoAccount.findUniqueOrThrow({ where: { businessId: s.business.id } });
    expect(acc.accessTokenEnc).not.toContain("SELLER-TOKEN");
    expect(acc.nickname).toBe("BARBERIA_TEST");
  });
});
