import { describe, expect, it } from "vitest";
import { normalizeArPhone } from "@/lib/phone";
import { createBookingToken, verifyBookingToken } from "@/lib/signed-links";
import { addDays, localDateOf, weekdayOf, hhmmToMinute } from "@/lib/time";
import { slugify } from "@/lib/slug";

describe("normalizeArPhone", () => {
  it.each([
    ["0261 15 512-3456", "+5492615123456"],
    ["261 5123456", "+5492615123456"],
    ["2615123456", "+5492615123456"],
    ["+54 9 261 512 3456", "+5492615123456"],
    ["54 261 5123456", "+5492615123456"],
    ["5123456", "+5492615123456"],
    ["15 5123456", "+5492615123456"],
    ["011 15 4123-4567", "+5491141234567"],
    ["+54 9 11 4123 4567", "+5491141234567"],
  ])("%s → %s", (raw, expected) => {
    expect(normalizeArPhone(raw)).toBe(expected);
  });

  it.each(["", "abc", "123", "0261 4"])("inválido: %s", (raw) => {
    expect(normalizeArPhone(raw)).toBeNull();
  });
});

describe("booking token", () => {
  it("ida y vuelta", () => {
    expect(verifyBookingToken(createBookingToken("ck_123"))).toBe("ck_123");
  });
  it("rechaza tokens alterados", () => {
    const t = createBookingToken("ck_123");
    expect(verifyBookingToken(t.slice(0, -2) + "xx")).toBeNull();
    expect(verifyBookingToken("basura")).toBeNull();
  });
});

describe("time", () => {
  it("weekday", () => expect(weekdayOf("2026-12-14")).toBe(1));
  it("addDays cruza mes", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));
  it("localDateOf en Mendoza", () =>
    expect(localDateOf(new Date("2026-12-15T02:00:00Z"), "America/Argentina/Mendoza")).toBe("2026-12-14"));
  it("hhmm", () => expect(hhmmToMinute("09:30")).toBe(570));
});

describe("slugify", () => {
  it("saca acentos y símbolos", () => expect(slugify("Barbería Ñandú & Co.")).toBe("barberia-nandu-co"));
});

import { parseRanges, formatRanges } from "@/lib/hours";
describe("parseRanges", () => {
  it("turno partido", () =>
    expect(parseRanges("16:00-20:00, 9-13")).toEqual([
      { startMinute: 540, endMinute: 780 },
      { startMinute: 960, endMinute: 1200 },
    ]));
  it("vacío = no trabaja", () => expect(parseRanges("  ")).toEqual([]));
  it("rechaza solapes y basura", () => {
    expect(() => parseRanges("9-13, 12-14")).toThrow();
    expect(() => parseRanges("mañana")).toThrow();
    expect(() => parseRanges("13-9")).toThrow();
  });
  it("formatRanges", () => expect(formatRanges([{ startMinute: 540, endMinute: 780 }])).toBe("09:00-13:00"));
});
