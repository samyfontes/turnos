/**
 * Negocios de demo para mostrar la app (barbería + estética): `npm run db:seed:demo`
 *
 * Crea (o actualiza) los usuarios dueños con la contraseña de DEMO_PASSWORD y regenera los negocios
 * con turnos alrededor de hoy. Después se regeneran solos cada madrugada (ver src/lib/demo.ts).
 *
 *   DEMO_PASSWORD='…' npm run db:seed:demo                          # base local
 *   DEMO_PASSWORD='…' DEMO_PROD=1 DATABASE_URL='…' npm run db:seed:demo   # producción, a propósito
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEMO_BUSINESSES, resetDemo } from "../src/lib/demo";

const url = process.env.DATABASE_URL ?? "";
const local = /localhost|127\.0\.0\.1/.test(url);
if (!local && process.env.DEMO_PROD !== "1") throw new Error("No es la base local: para producción poné DEMO_PROD=1");
const password = process.env.DEMO_PASSWORD ?? "";
if (password.length < 8) throw new Error("Poné DEMO_PASSWORD (mínimo 8 caracteres)");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

async function main() {
  const hash = await hashPassword(password);
  for (const spec of DEMO_BUSINESSES) {
    const user = await db.user.upsert({
      where: { email: spec.ownerEmail },
      create: { id: randomUUID(), name: spec.ownerName, email: spec.ownerEmail, emailVerified: true },
      update: { name: spec.ownerName, emailVerified: true },
    });
    const account = await db.account.findFirst({ where: { userId: user.id, providerId: "credential" } });
    if (account) await db.account.update({ where: { id: account.id }, data: { password: hash } });
    else await db.account.create({ data: { id: randomUUID(), userId: user.id, accountId: user.id, providerId: "credential", password: hash } });
  }
  const n = await resetDemo(db);
  console.log(`✔ Demo lista (${n} turnos):`);
  for (const s of DEMO_BUSINESSES) console.log(`  /${s.slug}  ·  login: ${s.ownerEmail}`);
}

main().finally(() => db.$disconnect());
