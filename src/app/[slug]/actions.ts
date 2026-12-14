"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { BookingError, createBooking } from "@/lib/bookings";
import { createBookingToken } from "@/lib/signed-links";
import { startDepositCheckout } from "@/lib/mercadopago/deposits";
import { clientIp, enforce, LIMITS, RateLimitError } from "@/lib/rate-limit";
import { publicBooking } from "@/lib/billing";

export type PublicBookingState = { error?: string; slotTaken?: boolean } | undefined;

const schema = z.object({
  slug: z.string().min(1),
  serviceId: z.string().min(1),
  staffId: z.string().min(1), // "any" = cualquiera
  startsAt: z.string().datetime(),
  name: z.string().trim().min(2, "Poné tu nombre").max(60),
  phone: z.string().trim().min(6, "Poné tu celular"),
  email: z.string().trim().email("Revisá el email"),
  website: z.string().max(0).optional(), // honeypot anti-bots
});

export async function bookPublic(_: PublicBookingState, formData: FormData): Promise<PublicBookingState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const business = await db.business.findUnique({
    where: { slug: d.slug },
    select: { id: true, subscription: { select: { status: true, trialEndsAt: true, currentPeriodEnd: true, pausedAt: true } } },
  });
  if (!business) return { error: "Negocio no encontrado" };
  if (!publicBooking(business.subscription, new Date()).open) {
    return { error: "Este negocio no está tomando turnos online por ahora. Escribile para coordinar." };
  }

  try {
    const ip = await clientIp();
    await enforce([
      { key: `book:ip:${ip}`, rule: LIMITS.bookingPerIp },
      { key: `book:phone:${business.id}:${d.phone.replace(/\D/g, "")}`, rule: LIMITS.bookingPerPhone },
      { key: `book:biz:${business.id}`, rule: LIMITS.bookingPerBusiness },
    ]);
  } catch (e) {
    if (e instanceof RateLimitError) return { error: e.message };
    throw e;
  }

  let bookingId: string;
  let held = false;
  try {
    const booking = await createBooking({
      businessId: business.id,
      serviceId: d.serviceId,
      staffId: d.staffId === "any" ? null : d.staffId,
      startsAt: new Date(d.startsAt),
      customer: { name: d.name, phone: d.phone, email: d.email },
      source: "PUBLIC",
    });
    bookingId = booking.id;
    held = booking.status === "HOLD";
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message, slotTaken: e.code === "SLOT_TAKEN" };
    throw e;
  }

  if (held) {
    let checkoutUrl: string;
    try {
      checkoutUrl = await startDepositCheckout(bookingId);
    } catch (e) {
      console.error("[mp] checkout", bookingId, e);
      // Liberar el horario: sin link de pago, el turno no puede confirmarse
      await db.booking.updateMany({
        where: { id: bookingId, status: "HOLD" },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelledBy: "system:checkout_failed" },
      });
      return { error: "No pudimos abrir Mercado Pago para la seña. Probá de nuevo en un rato o escribile al negocio." };
    }
    redirect(checkoutUrl);
  }
  redirect(`/t/${createBookingToken(bookingId)}?nuevo=1`);
}
