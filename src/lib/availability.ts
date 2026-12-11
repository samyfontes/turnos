import { localToUtc } from "./time";

export type Window = { startMinute: number; endMinute: number };
export type Busy = { startsAt: Date; endsAt: Date };

export type SlotInput = {
  /** Día local "YYYY-MM-DD" */
  date: string;
  timezone: string;
  durationMinutes: number;
  stepMinutes: number;
  /** Franjas de trabajo de ese día de la semana */
  windows: Window[];
  /** Turnos activos + francos que pisan ese día */
  busy: Busy[];
  now: Date;
  minNoticeMinutes: number;
};

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  aStart < bEnd && aEnd > bStart;

/**
 * Horarios de inicio libres para un profesional en un día.
 * Puro y sin I/O: toda la lógica de "cuándo se puede reservar" vive acá y se testea aislada.
 * Los slots se alinean al inicio de cada franja cada `stepMinutes`.
 */
export function computeSlots(input: SlotInput): Date[] {
  const { date, timezone, durationMinutes, stepMinutes, windows, busy, now, minNoticeMinutes } =
    input;
  if (durationMinutes <= 0 || stepMinutes <= 0) return [];

  const earliest = now.getTime() + minNoticeMinutes * 60_000;
  const busyMs = busy.map((b) => [b.startsAt.getTime(), b.endsAt.getTime()] as const);
  const slots = new Map<number, Date>();

  for (const w of windows) {
    for (let m = w.startMinute; m + durationMinutes <= w.endMinute; m += stepMinutes) {
      const start = localToUtc(date, m, timezone).getTime();
      const end = start + durationMinutes * 60_000;
      if (start < earliest) continue;
      if (busyMs.some(([bs, be]) => overlaps(start, end, bs, be))) continue;
      slots.set(start, new Date(start));
    }
  }
  return [...slots.values()].sort((a, b) => a.getTime() - b.getTime());
}
