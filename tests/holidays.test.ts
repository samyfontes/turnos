import { describe, expect, it } from "vitest";
import { easterSunday, holidaysOf, upcomingHolidays } from "@/lib/holidays";

describe("feriados", () => {
  it("Pascua en años conocidos", () => {
    expect(easterSunday(2025)).toBe("2025-04-20");
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
  });
  it("Carnaval y Viernes Santo 2027", () => {
    const h = holidaysOf(2027);
    expect(h.filter((x) => x.name === "Carnaval").map((x) => x.date)).toEqual(["2027-02-08", "2027-02-09"]);
    expect(h.find((x) => x.name === "Viernes Santo")?.date).toBe("2027-03-26");
  });
  it("próximos desde diciembre cruza el año", () => {
    expect(upcomingHolidays("2026-12-11", 30).map((h) => h.date)).toEqual(["2026-12-25", "2027-01-01"]);
  });
});
