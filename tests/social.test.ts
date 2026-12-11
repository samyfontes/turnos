import { describe, expect, it } from "vitest";
import { normalizeInstagram } from "@/lib/social";
import { whatsappReminderText } from "@/lib/notifications/templates";

describe("normalizeInstagram", () => {
  it.each([
    ["@Barberia.Nico", "barberia.nico"],
    ["barberia_nico", "barberia_nico"],
    ["instagram.com/barberia_nico/", "barberia_nico"],
    ["https://www.instagram.com/barberia_nico?igsh=abc123", "barberia_nico"],
  ])("%s → %s", (raw, out) => expect(normalizeInstagram(raw)).toBe(out));

  it.each(["", "@", "con espacios", "a".repeat(31), "<script>"])("rechaza %j", (raw) => expect(normalizeInstagram(raw)).toBeNull());
});

describe("whatsappReminderText", () => {
  it("usa el primer nombre, la fecha local y el link para confirmar", () => {
    const text = whatsappReminderText({
      customerName: "Juan Pérez",
      businessName: "Barbería Demo",
      serviceName: "Corte",
      staffName: "Nico",
      startsAt: "2026-12-15T12:30:00.000Z", // 09:30 en Mendoza
      timezone: "America/Argentina/Mendoza",
      manageUrl: "https://turnos.test/t/abc",
    });
    expect(text).toMatch(/^Hola Juan! 👋/);
    expect(text).toContain("09:30");
    expect(text).toContain("Corte con Nico");
    expect(text).toContain("https://turnos.test/t/abc");
  });
});
