/**
 * Feriados nacionales de Argentina que se pueden calcular con certeza:
 * los inamovibles (fecha fija) y los que dependen de Pascua (Carnaval, Viernes Santo).
 * Los trasladables (17/6, 17/8, 12/10, 20/11) y los "puente" los define el Gobierno cada año: se cargan a mano.
 */
const FIXED: [string, string][] = [
  ["01-01", "Año Nuevo"],
  ["03-24", "Día de la Memoria"],
  ["04-02", "Malvinas"],
  ["05-01", "Día del Trabajador"],
  ["05-25", "Revolución de Mayo"],
  ["06-20", "Día de la Bandera"],
  ["07-09", "Día de la Independencia"],
  ["12-08", "Inmaculada Concepción"],
  ["12-25", "Navidad"],
];

/** Domingo de Pascua (algoritmo anónimo gregoriano), como YYYY-MM-DD. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const shift = (date: string, days: number) => {
  const t = new Date(`${date}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
};

export type Holiday = { date: string; name: string };

export function holidaysOf(year: number): Holiday[] {
  const easter = easterSunday(year);
  return [
    ...FIXED.map(([md, name]) => ({ date: `${year}-${md}`, name })),
    { date: shift(easter, -48), name: "Carnaval" },
    { date: shift(easter, -47), name: "Carnaval" },
    { date: shift(easter, -2), name: "Viernes Santo" },
  ].sort((x, y) => x.date.localeCompare(y.date));
}

/** Feriados entre `from` y `from + days` (inclusive). */
export function upcomingHolidays(from: string, days = 365): Holiday[] {
  const to = shift(from, days);
  const y = Number(from.slice(0, 4));
  return [...holidaysOf(y), ...holidaysOf(y + 1)].filter((h) => h.date >= from && h.date <= to);
}
