import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { sendEmailNow } from "./notifications/channels/email";
import { loginCodeEmail } from "./notifications/templates";
import { consume, LIMITS } from "./rate-limit";

// Cada red aparece solo si están sus credenciales (ver docs/LOGIN.md).
export const socialEnabled = {
  google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  facebook: Boolean(process.env.FACEBOOK_CLIENT_ID && process.env.FACEBOOK_CLIENT_SECRET),
};

const socialProviders = {
  ...(socialEnabled.google && {
    google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! },
  }),
  ...(socialEnabled.facebook && {
    facebook: { clientId: process.env.FACEBOOK_CLIENT_ID!, clientSecret: process.env.FACEBOOK_CLIENT_SECRET! },
  }),
};

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  socialProviders,
  // Mail + contraseña: en iOS, la app agregada al inicio no comparte sesión con Safari, así que el login
  // no puede depender de tocar un link del mail (se abre en Safari). Todo se resuelve dentro de la app.
  // Al crear la cuenta se pide un código por mail (una sola vez): prueba que el email es suyo, que es lo que
  // habilita sumarse a un equipo por invitación (ver acceptPendingInvite).
  emailAndPassword: { enabled: true, minPasswordLength: 8, requireEmailVerification: true },
  emailVerification: { sendOnSignUp: true, sendOnSignIn: true, autoSignInAfterVerification: true },
  session: { expiresIn: 60 * 60 * 24 * 60 }, // 60 días: el barbero no quiere loguearse seguido
  // Límites de pedidos guardados en Postgres (en serverless, "memory" no sirve: cada instancia cuenta por su lado)
  rateLimit: {
    enabled: process.env.NODE_ENV === "production" || process.env.RATE_LIMIT_FORCE === "1",
    window: 60,
    max: 60,
    customStorage: { consume: (key, rule) => consume(`auth:${key}`, rule) },
    customRules: {
      "/sign-in/email": LIMITS.passwordLoginPerIp,
      "/sign-up/email": LIMITS.signUpPerIp,
      "/email-otp/send-verification-otp": LIMITS.emailCodePerIp,
      "/forget-password/email-otp": LIMITS.emailCodePerIp,
      "/email-otp/request-password-reset": LIMITS.emailCodePerIp,
      "/sign-in/email-otp": { window: 60, max: 10 },
      "/email-otp/reset-password": { window: 60, max: 10 },
    },
  },
  // Solo headers que pisa nuestro proxy (Vercel / nginx), no los que manda el cliente
  advanced: { ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] } },
  plugins: [
    // Código de 6 dígitos por mail: para entrar sin contraseña y para crear o cambiar la contraseña.
    // Se escribe en la app (no es un link), así funciona también en la app instalada en iOS.
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10,
      allowedAttempts: 5,
      storeOTP: "hashed",
      overrideDefaultEmailVerification: true, // verificar el email con código, no con link
      // El código se manda directo (no por outbox): el usuario está esperando.
      sendVerificationOTP: async ({ email, otp, type }) => {
        // Tope por email además del de IP: que nadie le llene la casilla a otro desde muchas IPs.
        // Se descarta en silencio (no revelamos si el límite saltó ni si el email existe).
        const r = await consume(`emailcode:${email.toLowerCase()}`, LIMITS.emailCodePerEmail);
        if (!r.allowed) {
          console.warn("[auth] código por mail: límite por email alcanzado");
          return;
        }
        await sendEmailNow({ to: email, ...loginCodeEmail({ code: otp, purpose: type === "forget-password" ? "password" : type === "email-verification" ? "verify" : "login" }) });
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
