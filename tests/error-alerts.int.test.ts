import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock("@/lib/notifications/channels/email", () => ({
  sendEmailNow: vi.fn(async (m: { to: string; subject: string; text: string }) => {
    sent.push(m);
    return { providerMessageId: "test" };
  }),
}));

const { alertServerError } = await import("@/lib/error-alerts");
const report = (message: string, routePath = "/t/[token]") => ({ message, method: "POST", routePath, routeType: "action", stack: "Error: x\n at y" });

describe("avisos de error por email", () => {
  beforeEach(async () => {
    sent.length = 0;
    await db.$executeRawUnsafe(`TRUNCATE "RateLimit"`);
    process.env.ERROR_ALERTS_FORCE = "1";
    process.env.ADMIN_EMAILS = "yo@test.local";
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    delete process.env.ERROR_ALERTS_FORCE;
    await db.$disconnect();
  });

  it("avisa una vez por error y por hora (no inunda la casilla)", async () => {
    for (let i = 0; i < 5; i++) await alertServerError(report("se rompió X"));
    await alertServerError(report("otro error"));
    expect(sent.map((m) => m.subject)).toEqual(["⚠️ TurnOS: error en /t/[token]", "⚠️ TurnOS: error en /t/[token]"]);
    expect(sent[0].text).toContain("se rompió X");
  });

  it("tope global de 10 por hora", async () => {
    for (let i = 0; i < 15; i++) await alertServerError(report(`error ${i}`));
    expect(sent).toHaveLength(10);
  });

  it("sin admins configurados no manda nada y no rompe", async () => {
    process.env.ADMIN_EMAILS = "";
    await expect(alertServerError(report("x"))).resolves.toBeUndefined();
    expect(sent).toHaveLength(0);
  });
});
