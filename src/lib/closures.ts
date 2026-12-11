import "server-only";
import { db } from "./db";
import { addDays, hhmmToMinute, localToUtc } from "./time";

export class ClosureError extends Error {}

/**
 * Cierra el local de `from` a `to` (fechas locales, inclusive).
 * Con horas: desde `fromTime` del primer día hasta `toTime` del último (ej. 24/12 desde las 14:00).
 */
export async function createClosure(p: {
  businessId: string;
  timezone: string;
  from: string;
  to: string;
  fromTime?: string | null;
  toTime?: string | null;
  reason?: string | null;
  now?: Date;
}) {
  const startsAt = localToUtc(p.from, p.fromTime ? hhmmToMinute(p.fromTime) : 0, p.timezone);
  const endsAt = p.toTime ? localToUtc(p.to, hhmmToMinute(p.toTime), p.timezone) : localToUtc(addDays(p.to, 1), 0, p.timezone);
  if (endsAt <= startsAt) throw new ClosureError("El cierre tiene que terminar después de empezar");
  if (endsAt.getTime() <= (p.now ?? new Date()).getTime()) throw new ClosureError("Ese cierre ya pasó");
  if (endsAt.getTime() - startsAt.getTime() > 120 * 86_400_000) throw new ClosureError("Un cierre puede durar hasta 120 días");
  return db.businessClosure.create({
    data: { businessId: p.businessId, startsAt, endsAt, reason: p.reason?.trim().slice(0, 80) || null },
  });
}

/** Cierres vigentes o futuros, con los turnos confirmados que quedaron adentro (para moverlos o avisar). */
export async function upcomingClosures(businessId: string, now = new Date()) {
  const closures = await db.businessClosure.findMany({
    where: { businessId, endsAt: { gt: now } },
    orderBy: { startsAt: "asc" },
  });
  return Promise.all(
    closures.map(async (c) => ({
      ...c,
      bookings: await db.booking.findMany({
        where: {
          businessId,
          status: { in: ["CONFIRMED", "HOLD"] },
          startsAt: { lt: c.endsAt },
          endsAt: { gt: c.startsAt > now ? c.startsAt : now },
        },
        orderBy: { startsAt: "asc" },
        select: { id: true, startsAt: true, customer: { select: { name: true } } },
      }),
    })),
  );
}
