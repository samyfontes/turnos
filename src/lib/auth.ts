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
  plugins: [
    magicLink({
      expiresIn: 60 * 15,
      // El login se manda directo (no por outbox): el usuario está esperando.
      sendMagicLink: async ({ email, url }) => {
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
