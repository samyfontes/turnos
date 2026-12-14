/**
 * Datos de demo para desarrollo local: `npm run db:seed`
 * Login: entrá con demo@turnos.local (con «Entrar con un código por mail»: el código sale en la consola de `npm run dev`).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("No correr el seed en producción");
  await db.business.deleteMany({ where: { slug: "demo" } });

  const user = await db.user.upsert({
    where: { email: "demo@turnos.local" },
    create: { id: "demo-user", name: "Nico", email: "demo@turnos.local", emailVerified: true },
    update: {},
  });

  const business = await db.business.create({
    data: {
      slug: "demo",
      name: "Barbería Demo",
      address: "Av. San Martín 1234, Godoy Cruz",
      phone: "+5492615123456",
      memberships: { create: { userId: user.id, role: "OWNER" } },
      subscription: { create: { status: "TRIAL", priceArs: 20000, trialEndsAt: new Date(Date.now() + 14 * 86_400_000) } },
    },
  });

  const services = await Promise.all(
    [
      { name: "Corte", durationMinutes: 30, priceArs: 10000, sortOrder: 0 },
      { name: "Corte + barba", durationMinutes: 45, priceArs: 14000, sortOrder: 1 },
      { name: "Barba", durationMinutes: 20, priceArs: 6000, sortOrder: 2 },
    ].map((s) => db.service.create({ data: { ...s, businessId: business.id } })),
  );

  const hours = [1, 2, 3, 4, 5, 6].flatMap((weekday) => [
    { weekday, startMinute: 9 * 60, endMinute: 13 * 60 },
    { weekday, startMinute: 16 * 60, endMinute: 20 * 60 },
  ]);
  for (const [i, name] of ["Nico", "Fede"].entries()) {
    await db.staff.create({
      data: {
        businessId: business.id,
        name,
        sortOrder: i,
        userId: i === 0 ? user.id : null,
        services: { create: services.map((s) => ({ serviceId: s.id })) },
        workingHours: { create: hours },
      },
    });
  }
  console.log(`✔ Seed listo → http://localhost:3100/demo  ·  login: demo@turnos.local`);
}

main().finally(() => db.$disconnect());
