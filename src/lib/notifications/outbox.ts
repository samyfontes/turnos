import type { Prisma } from "@/generated/prisma/client";
import type { NotificationChannel } from "@/generated/prisma/enums";
import type { TemplateName, TemplatePayloads } from "./templates";

type Tx = Prisma.TransactionClient;

export type EnqueueInput<K extends TemplateName> = {
  channel?: NotificationChannel;
  template: K;
  to: string;
  payload: TemplatePayloads[K];
  scheduledFor?: Date;
  businessId?: string;
  bookingId?: string;
  dedupeKey?: string;
};

/**
 * Encola una notificación dentro de la misma transacción que el cambio de dominio:
 * si el turno no se guarda, el mensaje tampoco sale (y viceversa).
 */
export async function enqueue<K extends TemplateName>(tx: Tx, input: EnqueueInput<K>) {
  const data = {
    channel: input.channel ?? "EMAIL",
    template: input.template,
    to: input.to,
    payload: input.payload as unknown as Prisma.InputJsonValue,
    scheduledFor: input.scheduledFor ?? new Date(),
    businessId: input.businessId,
    bookingId: input.bookingId,
    dedupeKey: input.dedupeKey,
  };
  if (input.dedupeKey) {
    return tx.notification.upsert({ where: { dedupeKey: input.dedupeKey }, create: data, update: {} });
  }
  return tx.notification.create({ data });
}

/** Cancela lo pendiente de un turno (ej. al cancelarlo, que no salga el recordatorio). */
export async function cancelPendingForBooking(tx: Tx, bookingId: string, templates?: TemplateName[]) {
  await tx.notification.updateMany({
    where: { bookingId, status: "PENDING", ...(templates ? { template: { in: templates } } : {}) },
    data: { status: "CANCELLED" },
  });
}

/**
 * Cuándo mandar el recordatorio:
 * - reservado con más de 26 h de anticipación → 24 h antes
 * - entre 4 h y 26 h → 2 h antes
 * - menos de 4 h → no hace falta
 */
export function reminderTime(startsAt: Date, now: Date): Date | null {
  const hoursAhead = (startsAt.getTime() - now.getTime()) / 3_600_000;
  if (hoursAhead > 26) return new Date(startsAt.getTime() - 24 * 3_600_000);
  if (hoursAhead > 4) return new Date(startsAt.getTime() - 2 * 3_600_000);
  return null;
}
