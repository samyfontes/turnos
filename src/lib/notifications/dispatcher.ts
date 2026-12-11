import "server-only";
import { db } from "../db";
import type { Notification } from "@/generated/prisma/client";
import { channels } from "./channels";
import { PermanentSendError } from "./channels/types";
import type { TemplateName, TemplatePayloads } from "./templates";

const MAX_ATTEMPTS = 5;
const BATCH = 50;

/** Plantillas que solo tienen sentido si el turno sigue confirmado. */
const REQUIRES_CONFIRMED: TemplateName[] = ["booking_reminder"];

/**
 * ¿Este aviso está apagado? Se revisa al momento de mandar (no al encolar): si el negocio apaga los
 * recordatorios hoy, tampoco salen los ya programados. Cancelación, cambio de horario y devolución de seña nunca se apagan.
 */
export async function suppressedReason(n: Pick<Notification, "channel" | "template" | "businessId" | "bookingId">): Promise<string | null> {
  if (n.channel !== "EMAIL" || !n.businessId) return null;
  const t = n.template as TemplateName;
  if (t !== "booking_reminder" && t !== "booking_confirmed" && t !== "owner_new_booking") return null;
  const biz = await db.business.findUnique({
    where: { id: n.businessId },
    select: { emailReminders: true, emailConfirmations: true, ownerEmailAlerts: true },
  });
  if (!biz) return null;
  if (t === "booking_reminder") {
    if (!biz.emailReminders) return "el negocio apagó los recordatorios por email";
    if (n.bookingId) {
      const b = await db.booking.findUnique({ where: { id: n.bookingId }, select: { customer: { select: { emailOptOutAt: true } } } });
      if (b?.customer.emailOptOutAt) return "el cliente pidió no recibir recordatorios";
    }
  }
  if (t === "booking_confirmed" && !biz.emailConfirmations) return "el negocio apagó las confirmaciones por email";
  if (t === "owner_new_booking" && !biz.ownerEmailAlerts) return "el negocio apagó los avisos de reservas nuevas";
  return null;
}

/**
 * Toma pendientes vencidas y las entrega. Pensado para correr por cron cada pocos minutos.
 * El reclamo con FOR UPDATE SKIP LOCKED + lockedUntil evita doble envío si dos corridas se pisan.
 */
export async function dispatchDue(now = new Date()) {
  const claimed = await db.$queryRaw<Notification[]>`
    UPDATE "Notification" SET "lockedUntil" = ${now}::timestamptz + interval '5 minutes', "updatedAt" = now()
    WHERE id IN (
      SELECT id FROM "Notification"
      WHERE status = 'PENDING' AND "scheduledFor" <= ${now}
        AND ("lockedUntil" IS NULL OR "lockedUntil" < ${now})
      ORDER BY "scheduledFor"
      LIMIT ${BATCH}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *`;

  const result = { sent: 0, failed: 0, skipped: 0, retried: 0 };

  for (const n of claimed) {
    try {
      if (REQUIRES_CONFIRMED.includes(n.template as TemplateName) && n.bookingId) {
        const booking = await db.booking.findUnique({ where: { id: n.bookingId }, select: { status: true } });
        if (booking?.status !== "CONFIRMED") {
          await db.notification.update({ where: { id: n.id }, data: { status: "CANCELLED", lockedUntil: null } });
          result.skipped++;
          continue;
        }
      }
      const off = await suppressedReason(n);
      if (off) {
        await db.notification.update({ where: { id: n.id }, data: { status: "CANCELLED", lockedUntil: null, lastError: `No enviado: ${off}` } });
        result.skipped++;
        continue;
      }
      const template = n.template as TemplateName;
      await channels[n.channel].send(n.to, template, n.payload as unknown as TemplatePayloads[typeof template]);
      await db.notification.update({
        where: { id: n.id },
        data: { status: "SENT", sentAt: new Date(), attempts: { increment: 1 }, lockedUntil: null, lastError: null },
      });
      result.sent++;
    } catch (err) {
      const attempts = n.attempts + 1;
      const permanent = err instanceof PermanentSendError || attempts >= MAX_ATTEMPTS;
      await db.notification.update({
        where: { id: n.id },
        data: {
          attempts,
          lastError: String(err instanceof Error ? err.message : err).slice(0, 500),
          lockedUntil: null,
          ...(permanent
            ? { status: "FAILED" }
            : { scheduledFor: new Date(Date.now() + 2 ** attempts * 60_000) }), // 2, 4, 8, 16 min
        },
      });
      if (permanent) result.failed++;
      else result.retried++;
    }
  }
  return result;
}
