/**
 * Negocios de demo para mostrarle la app a barberías y estéticas reales.
 *
 * - Dos negocios: una barbería y una estética, con equipo, servicios, clientes y turnos
 *   desde 3 semanas atrás hasta 2 semanas adelante, siempre alrededor de "hoy".
 * - Se regeneran solos todas las madrugadas (cron de dispatch) para que la agenda nunca quede vieja
 *   y se borren los turnos de prueba que se hayan sacado durante una demo.
 * - No mandan nada: los clientes no tienen email, los turnos se crean sin avisos en la cola
 *   y los avisos al dueño están apagados. No tienen suscripción, así que no aparecen en Facturación.
 * - Los usuarios (con su contraseña) los crea una sola vez `npm run db:seed:demo`; el reset no los toca.
 */
import type { BookingSource, BookingStatus, PrismaClient } from "../generated/prisma/client";
import { addDays, localDateOf, localToUtc, weekdayOf } from "./time";

const TZ = "America/Argentina/Mendoza";
const DAY = 86_400_000;

type Range = [number, number]; // minutos desde medianoche
type DemoSpec = {
  slug: string;
  name: string;
  description: string;
  address: string;
  ownerEmail: string;
  ownerName: string;
  staff: string[];
  services: { name: string; durationMinutes: number; priceArs: number; description?: string; /** solo en el sitio de demo, con Mercado Pago de prueba */ depositArs?: number }[];
  /** weekday (0 = domingo) → rangos de atención */
  hours: Record<number, Range[]>;
  firstNames: string[];
  lastNames: string[];
  notes: string[];
};

const h = (hh: number, mm = 0) => hh * 60 + mm;

export const DEMO_BUSINESSES: DemoSpec[] = [
  {
    slug: "demo-barberia",
    name: "Barbería Demo",
    description: "Cortes clásicos y modernos, barba con toalla caliente. Reservá tu turno online en 1 minuto.",
    address: "Av. Arístides Villanueva 450, Mendoza",
    ownerEmail: "demo.barberia@example.com",
    ownerName: "Nico",
    staff: ["Nico", "Fede", "Leo"],
    services: [
      { name: "Corte", durationMinutes: 30, priceArs: 12000 },
      { name: "Corte + barba", durationMinutes: 45, priceArs: 16000, depositArs: 4000 },
      { name: "Barba", durationMinutes: 20, priceArs: 7000, description: "Perfilado y toalla caliente" },
      { name: "Corte niño", durationMinutes: 30, priceArs: 9000, description: "Hasta 12 años" },
      { name: "Color / mechas", durationMinutes: 60, priceArs: 25000, depositArs: 8000 },
    ],
    hours: Object.fromEntries(
      [1, 2, 3, 4, 5].map((d) => [d, [[h(9), h(13)], [h(16), h(20)]] as Range[]]).concat([[6, [[h(9), h(14)]]]]),
    ),
    firstNames: ["Lucas", "Mateo", "Benja", "Thiago", "Santi", "Joaco", "Facu", "Nacho", "Tomi", "Fran", "Gonza", "Agus", "Lauti", "Juanma", "Bruno", "Martín", "Pablo", "Emi", "Rodri", "Seba"],
    lastNames: ["Gómez", "Pérez", "Sosa", "Molina", "Ruiz", "Funes", "Videla", "Aguirre", "Lucero", "Ortiz", "Correa", "Morales"],
    notes: ["Siempre degradé bajo", "Prefiere a Fede", "Viene con el hijo", "Barba corta, no tocar bigote", "Alérgico a la loción con alcohol"],
  },
  {
    slug: "demo-estetica",
    name: "Estética Demo",
    description: "Uñas, pestañas, cejas y faciales. Elegí el servicio y el horario que te quede cómodo.",
    address: "Belgrano 1120, Godoy Cruz",
    ownerEmail: "demo.estetica@example.com",
    ownerName: "Caro",
    staff: ["Caro", "Meli", "Sofi"],
    services: [
      { name: "Manicura semipermanente", durationMinutes: 60, priceArs: 15000 },
      { name: "Uñas esculpidas", durationMinutes: 90, priceArs: 24000, depositArs: 6000 },
      { name: "Lifting de pestañas", durationMinutes: 60, priceArs: 20000, depositArs: 5000 },
      { name: "Perfilado de cejas", durationMinutes: 30, priceArs: 8000 },
      { name: "Limpieza facial profunda", durationMinutes: 60, priceArs: 26000, description: "Con extracción y máscara", depositArs: 7000 },
      { name: "Pedicura", durationMinutes: 45, priceArs: 14000 },
    ],
    hours: Object.fromEntries(
      [1, 2, 3, 4, 5].map((d) => [d, [[h(10), h(19)]] as Range[]]).concat([[6, [[h(10), h(14)]]]]),
    ),
    firstNames: ["Sofía", "Valen", "Cami", "Juli", "Flor", "Agus", "Meli", "Lu", "Pili", "Martina", "Delfi", "Ro", "Belu", "Ana", "Paula", "Mica", "Lara", "Euge", "Vicky", "Mora"],
    lastNames: ["Gómez", "Fernández", "Díaz", "Romero", "Sosa", "Álvarez", "Torres", "Quiroga", "Videla", "Ponce", "Arias", "Cabrera"],
    notes: ["Piel sensible", "Le gusta el nude", "Viene cada 3 semanas", "Prefiere a Meli", "Alérgica al látex"],
  },
];

export const DEMO_SLUGS = DEMO_BUSINESSES.map((b) => b.slug);
export const DEMO_OWNER_EMAILS = DEMO_BUSINESSES.map((b) => b.ownerEmail);

/**
 * Sitio de demo (DEMO_MODE=1): un deploy aparte, con su propia base, solo para mostrar la app.
 * Ahí los servicios piden seña con Mercado Pago de prueba y cada noche se borra todo lo que se creó durante las demos.
 */
export const isDemoSite = () => process.env.DEMO_MODE === "1";

/** Aleatorio reproducible por negocio y por día: la demo de hoy es estable, la de mañana cambia. */
function rng(seedText: string) {
  let s = 0;
  for (const c of seedText) s = (s * 31 + c.charCodeAt(0)) % 2147483647;
  s = s || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Ocupación según el día: el pasado casi lleno, hoy y mañana bastante, y menos cuanto más lejos. */
function occupancy(dayOffset: number) {
  if (dayOffset < 0) return 0.72;
  if (dayOffset <= 1) return 0.65;
  if (dayOffset <= 4) return 0.45;
  if (dayOffset <= 8) return 0.25;
  return 0.1;
}

/** Borra y recrea los negocios de demo. Devuelve cuántos turnos creó. */
export async function resetDemo(db: PrismaClient, now = new Date()) {
  const today = localDateOf(now, TZ);
  let total = 0;
  for (const spec of DEMO_BUSINESSES) {
    const rnd = rng(`${spec.slug}:${today}`);
    const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

    await db.business.deleteMany({ where: { slug: spec.slug } });
    const owner = await db.user.findUnique({ where: { email: spec.ownerEmail }, select: { id: true } });

    const business = await db.business.create({
      data: {
        slug: spec.slug,
        name: spec.name,
        description: spec.description,
        address: spec.address,
        timezone: TZ,
        ownerEmailAlerts: false,
        staffSeeAll: true,
        createdAt: now,
        ...(owner && { memberships: { create: { userId: owner.id, role: "OWNER" } } }),
      },
    });

    const services = [];
    for (const [i, s] of spec.services.entries()) {
      const { depositArs, ...rest } = s;
      services.push(await db.service.create({ data: { ...rest, depositArs: isDemoSite() ? (depositArs ?? 0) : 0, businessId: business.id, sortOrder: i } }));
    }
    const hours = Object.entries(spec.hours).flatMap(([weekday, ranges]) =>
      ranges.map(([startMinute, endMinute]) => ({ weekday: Number(weekday), startMinute, endMinute })),
    );
    const staff = [];
    for (const [i, name] of spec.staff.entries()) {
      staff.push(
        await db.staff.create({
          data: {
            businessId: business.id,
            name,
            sortOrder: i,
            userId: i === 0 && owner ? owner.id : null,
            services: { create: services.map((s) => ({ serviceId: s.id })) },
            workingHours: { create: hours },
          },
        }),
      );
    }

    // Clientes: nombres reales de la zona, teléfonos de mentira (555), sin email → nunca reciben nada
    const used = new Set<string>();
    const customersData = [];
    for (let i = 0; customersData.length < 140 && i < 2000; i++) {
      const name = `${pick(spec.firstNames)} ${pick(spec.lastNames)}`;
      if (used.has(name)) continue;
      used.add(name);
      customersData.push({
        businessId: business.id,
        name,
        phone: `+549261555${String(1000 + customersData.length).padStart(4, "0")}`,
        notes: rnd() < 0.15 ? pick(spec.notes) : null,
        createdAt: new Date(now.getTime() - (30 + Math.floor(rnd() * 200)) * DAY),
      });
    }
    await db.customer.createMany({ data: customersData });
    const customers = await db.customer.findMany({ where: { businessId: business.id }, select: { id: true } });
    // Algunos clientes vienen mucho más que otros (habitués)
    const regulars = customers.slice(0, 20);
    // Un cliente viene como mucho una vez por día
    let usedToday = new Set<string>();
    const pickCustomer = () => {
      for (let i = 0; i < 30; i++) {
        const id = (rnd() < 0.3 ? pick(regulars) : pick(customers)).id;
        if (!usedToday.has(id)) return usedToday.add(id), id;
      }
      return null;
    };

    const bookings: {
      businessId: string; staffId: string; serviceId: string; customerId: string; startsAt: Date; endsAt: Date;
      status: BookingStatus; source: BookingSource; priceArs: number; createdAt: Date;
      customerConfirmedAt: Date | null; whatsappRemindedAt: Date | null; cancelledAt: Date | null; cancelledBy: string | null;
    }[] = [];

    for (let offset = -21; offset <= 14; offset++) {
      const date = addDays(today, offset);
      const ranges = spec.hours[weekdayOf(date)] ?? [];
      const fill = occupancy(offset);
      usedToday = new Set();
      for (const st of staff) {
        for (const [from, to] of ranges) {
          let cursor = from;
          while (cursor < to) {
            const service = pick(services);
            if (cursor + service.durationMinutes > to || rnd() > fill) {
              cursor += 15 * (1 + Math.floor(rnd() * 2));
              continue;
            }
            const customerId = pickCustomer();
            if (!customerId) break;
            const startsAt = localToUtc(date, cursor, TZ);
            const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
            cursor += service.durationMinutes;

            const past = endsAt.getTime() <= now.getTime();
            const r = rnd();
            let status: BookingStatus = past ? "COMPLETED" : "CONFIRMED";
            if (r < 0.06) status = "CANCELLED";
            else if (past && r < 0.11) status = "NO_SHOW";

            const createdAt = new Date(Math.min(now.getTime() - 60_000, startsAt.getTime() - (1 + Math.floor(rnd() * 6)) * DAY - Math.floor(rnd() * 12) * 3_600_000));
            const source: BookingSource = rnd() < 0.62 ? "PUBLIC" : "MANUAL";
            const soon = startsAt.getTime() - now.getTime() < 2 * DAY;
            bookings.push({
              businessId: business.id,
              staffId: st.id,
              serviceId: service.id,
              customerId,
              startsAt,
              endsAt,
              status,
              source,
              priceArs: service.priceArs,
              createdAt,
              customerConfirmedAt: status !== "CANCELLED" && (past || soon) && rnd() < 0.6 ? new Date(Math.max(createdAt.getTime(), startsAt.getTime() - DAY)) : null,
              whatsappRemindedAt: (past || soon) && rnd() < 0.3 ? new Date(Math.max(createdAt.getTime(), startsAt.getTime() - 20 * 3_600_000)) : null,
              cancelledAt: status === "CANCELLED" ? new Date(Math.max(createdAt.getTime(), startsAt.getTime() - 6 * 3_600_000)) : null,
              cancelledBy: status === "CANCELLED" ? (rnd() < 0.7 ? "customer" : "business") : null,
            });
          }
        }
      }
    }
    // Los cancelados que no llegaron a pasar no pueden quedar en el pasado como "cancelados mañana"
    for (const b of bookings) if (b.cancelledAt && b.cancelledAt.getTime() > now.getTime()) b.cancelledAt = new Date(now.getTime() - 3_600_000);
    await db.booking.createMany({ data: bookings });
    total += bookings.length;
  }
  return total;
}

/**
 * Para el cron: regenera la demo una vez por día, de madrugada (hora de Mendoza),
 * y solo si ya existe (la crea `npm run db:seed:demo`).
 */
export async function maybeResetDemo(db: PrismaClient, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(now));
  if (hour < 4 || hour > 6) return null;
  const existing = await db.business.findMany({ where: { slug: { in: DEMO_SLUGS } }, select: { createdAt: true } });
  if (existing.length === 0) return null;
  const today = localDateOf(now, TZ);
  if (existing.every((b) => localDateOf(b.createdAt, TZ) === today)) return null;
  if (isDemoSite()) {
    // En el sitio de demo se borra también lo que se creó probando: negocios armados en vivo y sus usuarios
    await db.business.deleteMany({ where: { slug: { notIn: DEMO_SLUGS } } });
    await db.user.deleteMany({ where: { email: { notIn: DEMO_OWNER_EMAILS } } });
  }
  return resetDemo(db, now);
}
