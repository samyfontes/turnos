import { hhmmToMinute, minuteToHhmm } from "./time";

export type Range = { startMinute: number; endMinute: number };

/** "09:00-13:00, 16-20" → franjas ordenadas. Vacío = no trabaja ese día. */
export function parseRanges(input: string): Range[] {
  const out: Range[] = [];
  for (const part of input.split(/[,;]/).map((p) => p.trim()).filter(Boolean)) {
    const m = /^(\d{1,2}(?::\d{2})?)\s*(?:-|a|–)\s*(\d{1,2}(?::\d{2})?)$/.exec(part);
    if (!m) throw new Error(`No entiendo "${part}". Usá el formato 09:00-13:00`);
    const norm = (t: string) => (t.includes(":") ? t : `${t}:00`);
    const startMinute = hhmmToMinute(norm(m[1]));
    const endMinute = hhmmToMinute(norm(m[2]));
    if (endMinute <= startMinute) throw new Error(`"${part}": la hora de fin tiene que ser después del inicio`);
    out.push({ startMinute, endMinute });
  }
  out.sort((a, b) => a.startMinute - b.startMinute);
  for (let i = 1; i < out.length; i++)
    if (out[i].startMinute < out[i - 1].endMinute) throw new Error("Hay franjas que se pisan");
  return out;
}

export const formatRanges = (ranges: Range[]) =>
  ranges.map((r) => `${minuteToHhmm(r.startMinute)}-${minuteToHhmm(r.endMinute)}`).join(", ");
