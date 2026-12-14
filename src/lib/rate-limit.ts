import "server-only";
import { headers } from "next/headers";
import { db } from "./db";

export type Rule = { window: number; max: number }; // window en segundos

/**
 * Registra un pedido contra `key` y dice si está permitido (ventana fija).
 * Un solo UPSERT atómico en Postgres: N pedidos simultáneos no pueden pasar todos con una lectura vieja.
 * Misma forma que `BetterAuthRateLimitStorage.consume`, así lo usa también el login.
 */
export async function consume(key: string, rule: Rule): Promise<{ allowed: boolean; retryAfter: number | null }> {
  const rows = await db.$queryRaw<{ count: number; elapsed: number }[]>`
    INSERT INTO "RateLimit" (key, count, "windowStart") VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN "RateLimit"."windowStart" <= now() - make_interval(secs => ${rule.window}) THEN 1 ELSE "RateLimit".count + 1 END,
      "windowStart" = CASE WHEN "RateLimit"."windowStart" <= now() - make_interval(secs => ${rule.window}) THEN now() ELSE "RateLimit"."windowStart" END
    RETURNING count, EXTRACT(EPOCH FROM (now() - "windowStart"))::float8 AS elapsed`;
  const { count, elapsed } = rows[0];
  if (count <= rule.max) return { allowed: true, retryAfter: null };
  return { allowed: false, retryAfter: Math.max(1, Math.ceil(rule.window - elapsed)) };
}

export class RateLimitError extends Error {
  constructor(public retryAfter: number) {
    super(`Demasiados intentos. Probá de nuevo en ${retryAfter < 90 ? `${retryAfter} segundos` : `${Math.ceil(retryAfter / 60)} minutos`}.`);
  }
}

/** Aplica varias reglas; la primera que se pase corta. */
export async function enforce(checks: { key: string; rule: Rule }[]) {
  for (const c of checks) {
    const r = await consume(c.key, c.rule);
    if (!r.allowed) throw new RateLimitError(r.retryAfter ?? c.rule.window);
  }
}

/**
 * IP del cliente. Solo headers que pone NUESTRO proxy (no el cliente):
 * Vercel pisa `x-real-ip`/`x-forwarded-for`; en un servidor propio, nginx debe setear `X-Real-IP $remote_addr`.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0];
  return ip?.trim() || "unknown";
}

/** Limpieza (cron): ventanas viejas ya no sirven. */
export async function purgeRateLimits(olderThanHours = 24) {
  const r = await db.$executeRaw`DELETE FROM "RateLimit" WHERE "windowStart" < now() - make_interval(hours => ${olderThanHours})`;
  return r;
}

/** Reglas de la app (en un solo lugar para ajustarlas fácil). */
export const LIMITS = {
  /** Reservas públicas desde una misma IP */
  bookingPerIp: { window: 3600, max: 10 },
  /** Reservas con un mismo celular en un mismo negocio */
  bookingPerPhone: { window: 86_400, max: 4 },
  /** Tope por negocio (inundación desde muchas IPs) */
  bookingPerBusiness: { window: 3600, max: 60 },
  /** Abrir pago de seña */
  payPerIp: { window: 3600, max: 20 },
  /** Confirmar / cancelar desde el link del turno */
  managePerIp: { window: 600, max: 20 },
  /** Crear negocio */
  onboardingPerUser: { window: 86_400, max: 5 },
  invitesPerBusiness: { window: 86_400, max: 20 },
  /** Login: pedir código por mail (por IP y por email) */
  emailCodePerIp: { window: 600, max: 5 },
  emailCodePerEmail: { window: 3600, max: 5 },
  /** Login con contraseña (por IP): frena probar contraseñas a lo bruto */
  passwordLoginPerIp: { window: 600, max: 10 },
  /** Crear cuenta (por IP) */
  signUpPerIp: { window: 3600, max: 5 },
} satisfies Record<string, Rule>;
