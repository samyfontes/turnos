import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { sendEmailNow } from "./notifications/channels/email";
import { magicLinkEmail } from "./notifications/templates";
import { consume, LIMITS } from "./rate-limit";

const google =
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
      }
    : undefined;

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  socialProviders: google,
  session: { expiresIn: 60 * 60 * 24 * 60 }, // 60 días: el barbero no quiere loguearse seguido
  // Límites de pedidos guardados en Postgres (en serverless, "memory" no sirve: cada instancia cuenta por su lado)
  rateLimit: {
    enabled: process.env.NODE_ENV === "production" || process.env.RATE_LIMIT_FORCE === "1",
    window: 60,
    max: 60,
    customStorage: { consume: (key, rule) => consume(`auth:${key}`, rule) },
    customRules: {
      "/sign-in/magic-link": LIMITS.magicLinkPerIp,
      "/magic-link/verify": { window: 60, max: 10 },
    },
  },
  // Solo headers que pisa nuestro proxy (Vercel / nginx), no los que manda el cliente
  advanced: { ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] } },
  plugins: [
    magicLink({
      expiresIn: 60 * 15,
      // El login se manda directo (no por outbox): el usuario está esperando.
      sendMagicLink: async ({ email, url }) => {
        // Tope por email además del de IP: que nadie le llene la casilla a otro desde muchas IPs.
        // Se descarta en silencio (no revelamos si el límite saltó ni si el email existe).
        const r = await consume(`magiclink:${email.toLowerCase()}`, LIMITS.magicLinkPerEmail);
        if (!r.allowed) {
          console.warn("[auth] magic link: límite por email alcanzado");
          return;
        }
        await sendEmailNow({ to: email, ...magicLinkEmail({ url }) });
      },
    }),
    nextCookies(), // debe ir último
  ],
});

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session.user;
}
