import "server-only";
import { db } from "./db";
import { ALL, bookingWhere, customerWhere, type Scope } from "./team";

export type CustomerStats = { visits: number; noShows: number; cancelled: number; spentArs: number; lastVisit: Date | null; next: Date | null };

const empty = (): CustomerStats => ({ visits: 0, noShows: 0, cancelled: 0, spentArs: 0, lastVisit: null, next: null });

/** Estadísticas de varios clientes en una sola consulta. "Visita" = turno marcado como "Vino". */
export async function statsFor(businessId: string, customerIds: string[], now = new Date(), scope: Scope = ALL) {
  const map = new Map<string, CustomerStats>(customerIds.map((id) => [id, empty()]));
  if (customerIds.length === 0) return map;
  const rows = await db.booking.groupBy({
    by: ["customerId", "status"],
    where: { businessId, ...bookingWhere(scope), customerId: { in: customerIds } },
    _count: { _all: true },
    _sum: { priceArs: true },
    _max: { startsAt: true },
  });
  for (const r of rows) {
    const s = map.get(r.customerId)!;
    if (r.status === "COMPLETED") {
      s.visits = r._count._all;
      s.spentArs = r._sum.priceArs ?? 0;
      s.lastVisit = r._max.startsAt;
    } else if (r.status === "NO_SHOW") s.noShows = r._count._all;
    else if (r.status === "CANCELLED") s.cancelled = r._count._all;
  }
  const upcoming = await db.booking.groupBy({
    by: ["customerId"],
    where: { businessId, ...bookingWhere(scope), customerId: { in: customerIds }, status: "CONFIRMED", startsAt: { gt: now } },
    _min: { startsAt: true },
  });
  for (const u of upcoming) map.get(u.customerId)!.next = u._min.startsAt;
  return map;
}

/** Búsqueda por nombre o teléfono (los dígitos que escriba, en cualquier formato). */
export async function searchCustomers(businessId: string, q: string, take = 50, scope: Scope = ALL) {
  const text = q.trim();
  const digits = text.replace(/\D/g, "");
  return db.customer.findMany({
    where: {
      businessId,
      ...customerWhere(scope),
      ...(text
        ? {
            OR: [
              { name: { contains: text, mode: "insensitive" as const } },
              ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
              { email: { contains: text, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { updatedAt: "desc" },
    take,
  });
}
