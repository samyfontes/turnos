import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Los mails no salen: guardamos el último código mandado a cada dirección.
const codes = new Map<string, string>();
vi.mock("@/lib/notifications/channels/email", () => ({
  sendEmailNow: async ({ to, text }: { to: string; text: string }) => {
    const m = text.match(/\b(\d{6})\b/);
    if (m) codes.set(to, m[1]);
  },
}));
// nextCookies() necesita un request de Next; acá llamamos al handler directo y leemos las cookies de la respuesta.
vi.mock("better-auth/next-js", () => ({ nextCookies: () => ({ id: "next-cookies" }) }));

const { auth } = await import("@/lib/auth");
const { db } = await import("@/lib/db");

const BASE = "http://test.local/api/auth";
async function call(path: string, body: unknown) {
  const res = await auth.handler(
    new Request(BASE + path, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://test.local" },
      body: JSON.stringify(body),
    }),
  );
  const json = await res.json().catch(() => null);
  return { status: res.status, json, sessionCookie: /session_token=/.test(res.headers.get("set-cookie") ?? "") };
}

describe("login dentro de la app (mail + contraseña y códigos)", () => {
  beforeEach(async () => {
    codes.clear();
    await db.$executeRawUnsafe(`TRUNCATE "user", "verification", "RateLimit" CASCADE`);
  });
  afterAll(async () => db.$disconnect());

  it("crear cuenta → no entra hasta confirmar el email → con el código entra → después entra con contraseña", async () => {
    const email = "barbero@test.local";
    const up = await call("/sign-up/email", { email, password: "clave-segura", name: "" });
    expect(up.status).toBe(200);
    expect(up.sessionCookie).toBe(false); // sin confirmar no hay sesión
    expect(codes.get(email)).toMatch(/^\d{6}$/);

    // Intenta entrar sin confirmar: lo frena y le manda un código nuevo
    codes.delete(email);
    const early = await call("/sign-in/email", { email, password: "clave-segura" });
    expect(early.status).toBe(403);
    expect(early.json?.code).toBe("EMAIL_NOT_VERIFIED");
    expect(codes.get(email)).toMatch(/^\d{6}$/);

    const bad = await call("/email-otp/verify-email", { email, otp: "000000" });
    expect(bad.status).toBe(400);

    const ok = await call("/email-otp/verify-email", { email, otp: codes.get(email) });
    expect(ok.status).toBe(200);
    expect(ok.sessionCookie).toBe(true); // entra solo
    expect((await db.user.findUniqueOrThrow({ where: { email } })).emailVerified).toBe(true);

    expect((await call("/sign-in/email", { email, password: "mal" })).status).toBe(401);
    const login = await call("/sign-in/email", { email, password: "clave-segura" });
    expect(login.status).toBe(200);
    expect(login.sessionCookie).toBe(true);
  });

  it("cuenta vieja sin contraseña (entraba por link): crea la contraseña con un código y entra", async () => {
    const email = "viejo@test.local";
    await db.user.create({ data: { id: "viejo", name: "Viejo", email, emailVerified: true } });
    expect((await call("/sign-in/email", { email, password: "nueva-clave" })).status).toBe(401);

    expect((await call("/email-otp/request-password-reset", { email })).status).toBe(200);
    const reset = await call("/email-otp/reset-password", { email, otp: codes.get(email), password: "nueva-clave" });
    expect(reset.status).toBe(200);
    expect((await call("/sign-in/email", { email, password: "nueva-clave" })).sessionCookie).toBe(true);
  });

  it("entrar con código sin contraseña", async () => {
    const email = "codigo@test.local";
    await db.user.create({ data: { id: "c", name: "C", email, emailVerified: true } });
    expect((await call("/email-otp/send-verification-otp", { email, type: "sign-in" })).status).toBe(200);
    expect((await call("/sign-in/email-otp", { email, otp: "111111" })).status).toBe(400);
    const r = await call("/sign-in/email-otp", { email, otp: codes.get(email) });
    expect(r.status).toBe(200);
    expect(r.sessionCookie).toBe(true);
  });

  it("crear cuenta con un email que ya existe no revela nada ni da acceso", async () => {
    const email = "existe@test.local";
    await db.user.create({ data: { id: "e", name: "E", email, emailVerified: true } });
    const r = await call("/sign-up/email", { email, password: "otra-clave", name: "" });
    expect(r.status).toBe(200);
    expect(r.sessionCookie).toBe(false);
    expect((await call("/sign-in/email", { email, password: "otra-clave" })).status).toBe(401);
  });
});
