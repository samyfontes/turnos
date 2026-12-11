import { describe, expect, it } from "vitest";
import { computeSlots } from "@/lib/availability";
import { localToUtc } from "@/lib/time";

const TZ = "America/Argentina/Mendoza"; // UTC-3, sin horario de verano
const base = {
  date: "2026-12-14", // lunes
  timezone: TZ,
  durationMinutes: 30,
  stepMinutes: 30,
  windows: [{ startMinute: 9 * 60, endMinute: 11 * 60 }],
  busy: [],
  now: new Date("2026-12-01T00:00:00Z"),
  minNoticeMinutes: 60,
};
const hhmm = (d: Date) =>
  d.toLocaleTimeString("es-AR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

describe("computeSlots", () => {
  it("genera slots dentro de la franja sin pasarse del cierre", () => {
    expect(computeSlots(base).map(hhmm)).toEqual(["09:00", "09:30", "10:00", "10:30"]);
  });

  it("convierte hora local de Mendoza a UTC (-3)", () => {
    expect(computeSlots(base)[0].toISOString()).toBe("2026-12-14T12:00:00.000Z");
  });

  it("servicio largo no entra al final de la franja", () => {
    const slots = computeSlots({ ...base, durationMinutes: 60 });
    expect(slots.map(hhmm)).toEqual(["09:00", "09:30", "10:00"]);
  });

  it("excluye slots que pisan un turno ocupado (rango semiabierto)", () => {
    const busy = [{ startsAt: localToUtc(base.date, 570, TZ), endsAt: localToUtc(base.date, 600, TZ) }]; // 9:30–10:00
    expect(computeSlots({ ...base, busy }).map(hhmm)).toEqual(["09:00", "10:00", "10:30"]);
  });

  it("turno partido: dos franjas el mismo día", () => {
    const windows = [
      { startMinute: 9 * 60, endMinute: 10 * 60 },
      { startMinute: 17 * 60, endMinute: 18 * 60 },
    ];
    expect(computeSlots({ ...base, windows }).map(hhmm)).toEqual(["09:00", "09:30", "17:00", "17:30"]);
  });

  it("respeta la anticipación mínima", () => {
    const now = localToUtc(base.date, 8 * 60 + 45, TZ); // 8:45, aviso 60 min ⇒ desde 9:45
    expect(computeSlots({ ...base, now }).map(hhmm)).toEqual(["10:00", "10:30"]);
  });

  it("step de 15 con servicio de 30", () => {
    const slots = computeSlots({ ...base, stepMinutes: 15, windows: [{ startMinute: 540, endMinute: 600 }] });
    expect(slots.map(hhmm)).toEqual(["09:00", "09:15", "09:30"]);
  });

  it("sin franjas no hay slots", () => {
    expect(computeSlots({ ...base, windows: [] })).toEqual([]);
  });
});
