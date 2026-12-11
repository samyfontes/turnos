import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { consume, enforce, purgeRateLimits, RateLimitError } from "@/lib/rate-limit";

describe("rate limit (Postgres)", () => {
  beforeEach(async () => {
    await db.$executeRawUnsafe(`TRUNCATE "RateLimit"`);
  });
  afterAll(async () => db.$disconnect());

  it("deja pasar hasta el máximo y después corta con retryAfter", async () => {
    const rule = { window: 60, max: 3 };
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await consume("k", rule));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false, false]);
    expect(results[3].retryAfter).toBeGreaterThan(0);
    expect(results[3].retryAfter).toBeLessThanOrEqual(60);
    expect((await consume("otra-clave", rule)).allowed).toBe(true); // claves independientes
  });

  it("pedidos simultáneos no se saltean el límite", async () => {
    const rule = { window: 60, max: 5 };
    const results = await Promise.all(Array.from({ length: 20 }, () => consume("simul", rule)));
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
  });

  it("la ventana se reinicia cuando vence", async () => {
    const rule = { window: 60, max: 1 };
    expect((await consume("v", rule)).allowed).toBe(true);
    expect((await consume("v", rule)).allowed).toBe(false);
    await db.$executeRawUnsafe(`UPDATE "RateLimit" SET "windowStart" = now() - interval '61 seconds' WHERE key = 'v'`);
    expect((await consume("v", rule)).allowed).toBe(true);
  });

  it("enforce corta en la primera regla que se pasa, con mensaje en castellano", async () => {
    await enforce([{ key: "a", rule: { window: 600, max: 1 } }]);
    const err = await enforce([{ key: "a", rule: { window: 600, max: 1 } }]).catch((e) => e);
    expect(err).toBeInstanceOf(RateLimitError);
    expect(err.message).toMatch(/Probá de nuevo en \d+ minutos/);
  });

  it("purge borra ventanas viejas", async () => {
    await consume("vieja", { window: 60, max: 1 });
    await db.$executeRawUnsafe(`UPDATE "RateLimit" SET "windowStart" = now() - interval '2 days'`);
    await consume("nueva", { window: 60, max: 1 });
    expect(await purgeRateLimits(24)).toBe(1);
    expect(await db.rateLimit.count()).toBe(1);
  });
});
