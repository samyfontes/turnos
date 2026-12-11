/**
 * Datos de prueba para ver la facturación: `npm run db:seed:billing`
 * Crea 4 barberías "prueba-*" con un mes de noviembre 2026 realista (turnos, emails, WhatsApp, señas)
 * y un plan distinto cada una. Se puede correr varias veces: borra y recrea solo las "prueba-*".
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type BillingPlan, type BookingStatus } from "../src/generated/prisma/client";

const url = process.env.DATABASE_URL ?? "";
if (process.env.NODE_ENV === "production" || !/localhost|127\.0\.0\.1/.test(url)) throw new Error("Solo en la base local");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

// Aleatorio reproducible: siempre los mismos números
let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

const NOMBRES = ["Lucas", "Mateo", "Benja", "Thiago", "Santi", "Joaco", "Facu", "Nacho", "Tomi", "Fran", "Gonza", "Agus", "Lauti", "Juanma", "Bruno"];
const APELLIDOS = ["Gómez", "Pérez", "Sosa", "Molina", "Ruiz", "Funes", "Videla", "Aguirre", "Lucero", "Ortiz"];

type Spec = {
  slug: string;
  name: string;
  owner: string;
  phone: string;
  barbers: string[];
  plan: BillingPlan;
  priceArs: number;
  perBookingArs?: number;
  includedBookings?: number;
  discountPct?: number;
  discountUntil?: Date;
  trialEndsAt: Date;
  onlinePerDay: number;
  manualPerDay: number;
  depositArs: number;
};

const SPECS: Spec[] = [
  {
    slug: "prueba-don-tito", name: "Barbería Don Tito", owner: "tito@prueba.local", phone: "+5492614001001",
    barbers: ["Tito", "Ramiro", "Ezequiel"], plan: "FIXED", priceArs: 20000,
    trialEndsAt: new Date("2026-09-20T03:00:00Z"), onlinePerDay: 5, manualPerDay: 2, depositArs: 3000,
  },
  {
    slug: "prueba-fade-club", name: "Fade Club", owner: "fade@prueba.local", phone: "+5492614001002",
    barbers: ["Leo", "Maxi"], plan: "PER_BOOKING", priceArs: 20000, perBookingArs: 300, includedBookings: 20,
    discountPct: 50, discountUntil: new Date("2027-05-01T03:00:00Z"),
    trialEndsAt: new Date("2026-10-10T03:00:00Z"), onlinePerDay: 3, manualPerDay: 1, depositArs: 0,
  },
  {
    slug: "prueba-navaja-norte", name: "Navaja Norte", owner: "navaja@prueba.local", phone: "+5492614001003",
    barbers: ["Cristian", "Pablo", "Iván", "Marcos"], plan: "PER_BOOKING", priceArs: 25000, perBookingArs: 350,
    trialEndsAt: new Date("2026-08-01T03:00:00Z"), onlinePerDay: 7, manualPerDay: 1, depositArs: 4000,
  },
  {
    slug: "prueba-el-corte", name: "El Corte Mendocino", owner: "elcorte@prueba.local", phone: "+5492614001004",
    barbers: ["Nahuel"], plan: "FIXED", priceArs: 15000,
    trialEndsAt: new Date("2026-11-18T03:00:00Z"), onlinePerDay: 2, manualPerDay: 1, depositArs: 0,
  },
];

async function main() {
  await db.business.deleteMany({ where: { slug: { startsWith: "prueba-" } } });
  await db.user.deleteMany({ where: { email: { endsWith: "@prueba.local" } } });

  for (const s of SPECS) {
    const owner = await db.user.create({ data: { id: `user-${s.slug}`, name: s.name, email: s.owner, emailVerified: true } });
    const b = await db.business.create({
      data: {
        slug: s.slug, name: s.name, phone: s.phone, address: "Mendoza",
        createdAt: new Date(s.trialEndsAt.getTime() - 14 * 86_400_000),
        memberships: { create: { userId: owner.id, role: "OWNER" } },
        subscription: {
          create: {
            status: s.trialEndsAt < new Date("2026-11-01") ? "ACTIVE" : "TRIAL",
            currentPeriodEnd: new Date("2026-12-20T03:00:00Z"),
            plan: s.plan, priceArs: s.priceArs, perBookingArs: s.perBookingArs ?? 300, includedBookings: s.includedBookings ?? 0,
            discountPct: s.discountPct ?? 0, discountUntil: s.discountUntil ?? null, trialEndsAt: s.trialEndsAt,
          },
        },
      },
    });
    const service = await db.service.create({ data: { businessId: b.id, name: "Corte", durationMinutes: 30, priceArs: 15000, depositArs: s.depositArs } });
    const staff = await Promise.all(s.barbers.map((name, i) => db.staff.create({ data: { businessId: b.id, name, sortOrder: i } })));
    const customers = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        db.customer.create({ data: { businessId: b.id, name: `${pick(NOMBRES)} ${pick(APELLIDOS)}`, phone: `+549261${s.phone.slice(-3)}${String(1000 + i)}`, email: `c${i}@${s.slug}.local` } }),
      ),
    );

    // Noviembre 2026, lunes a sábado. Horarios distintos por barbero: sin solapes.
    const slotUsed = new Set<string>();
    for (let day = 1; day <= 30; day++) {
      const date = new Date(Date.UTC(2026, 10, day));
      if (date.getUTCDay() === 0) continue;
      const total = s.onlinePerDay + s.manualPerDay + (rnd() < 0.5 ? 1 : 0);
      for (let k = 0; k < total; k++) {
        const source = k < s.onlinePerDay ? "PUBLIC" : "MANUAL";
        const st = pick(staff);
        let hour = 0;
        for (let t = 0; t < 20; t++) {
          hour = 9 + Math.floor(rnd() * 10);
          if (!slotUsed.has(`${day}-${st.id}-${hour}`)) break;
        }
        if (slotUsed.has(`${day}-${st.id}-${hour}`)) continue;
        slotUsed.add(`${day}-${st.id}-${hour}`);
        const startsAt = new Date(Date.UTC(2026, 10, day, hour + 3)); // hora Mendoza
        const createdAt = new Date(startsAt.getTime() - (1 + Math.floor(rnd() * 4)) * 86_400_000);
        if (createdAt < new Date("2026-11-01T03:00:00Z") && source === "PUBLIC" && rnd() < 0.5) continue;
        const r = rnd();
        const status: BookingStatus = r < 0.08 ? "CANCELLED" : r < 0.15 ? "NO_SHOW" : "COMPLETED";
        const deposit = source === "PUBLIC" && s.depositArs > 0;
        const booking = await db.booking.create({
          data: {
            businessId: b.id, staffId: st.id, serviceId: service.id, customerId: pick(customers).id,
            startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000), createdAt, source, status,
            priceArs: 15000, depositArs: deposit ? s.depositArs : 0,
            cancelledAt: status === "CANCELLED" ? createdAt : null, cancelledBy: status === "CANCELLED" ? "customer" : null,
            whatsappRemindedAt: rnd() < 0.3 ? new Date(startsAt.getTime() - 20 * 3_600_000) : null,
            customerConfirmedAt: rnd() < 0.5 ? new Date(startsAt.getTime() - 18 * 3_600_000) : null,
          },
        });
        if (deposit && status !== "CANCELLED") {
          await db.payment.create({ data: { businessId: b.id, bookingId: booking.id, amountArs: s.depositArs, status: "APPROVED", createdAt } });
        }
        // Confirmación + recordatorio por email
        for (const [template, at] of [["booking_confirmed", createdAt], ["booking_reminder", new Date(startsAt.getTime() - 24 * 3_600_000)]] as const) {
          if (at >= new Date("2026-12-01T03:00:00Z")) continue;
          await db.notification.create({
            data: { businessId: b.id, bookingId: booking.id, channel: "EMAIL", template, to: "cliente@prueba.local", payload: {}, scheduledFor: at, status: "SENT", sentAt: at },
          });
        }
      }
    }
    console.log(`✔ ${s.name}`);
  }
  console.log("Listo → http://localhost:3100/admin/facturacion?mes=2026-11");
}

main().finally(() => db.$disconnect());
