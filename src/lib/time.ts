import { TZDate } from "@date-fns/tz";

/** "YYYY-MM-DD" válido */
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDate(date: string) {
  if (!DATE_RE.test(date)) throw new Error(`Fecha inválida: ${date}`);
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
}

/** Instante UTC de `date` + `minute` minutos desde la medianoche, en la zona `tz`. */
export function localToUtc(date: string, minute: number, tz: string): Date {
  const { y, m, d } = parseDate(date);
  return new Date(new TZDate(y, m - 1, d, Math.floor(minute / 60), minute % 60, tz).getTime());
}

/** 0 = domingo … 6 = sábado, para una fecha calendario (independiente de zona). */
export function weekdayOf(date: string): number {
  const { y, m, d } = parseDate(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Fecha calendario "YYYY-MM-DD" de un instante en la zona `tz`. */
export function localDateOf(instant: Date, tz: string): string {
  const t = new TZDate(instant.getTime(), tz);
  const mm = String(t.getMonth() + 1).padStart(2, "0");
  const dd = String(t.getDate()).padStart(2, "0");
  return `${t.getFullYear()}-${mm}-${dd}`;
}

/** Suma días a una fecha calendario. */
export function addDays(date: string, days: number): string {
  const { y, m, d } = parseDate(date);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "HH:MM" → minutos */
export function hhmmToMinute(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!match) throw new Error(`Hora inválida: ${hhmm}`);
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 24 || m > 59 || (h === 24 && m > 0)) throw new Error(`Hora inválida: ${hhmm}`);
  return h * 60 + m;
}

export function minuteToHhmm(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const weekdayName = (n: number) => WEEKDAYS[n];

/** "jueves 12/12 · 10:30" en la zona del negocio */
export function formatDateTime(instant: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat("es-AR", {
    timeZone: tz,
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")}/${get("month")} · ${get("hour")}:${get("minute")}`;
}

export function formatTime(instant: Date, tz: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(instant);
}

/**
 * Hora actual para Server Components. Se renderizan una vez por request (son dinámicos),
 * así que leer el reloj es seguro; el wrapper deja explícito que es intencional.
 */
export const requestTime = () => Date.now();
