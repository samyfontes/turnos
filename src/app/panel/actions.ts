"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/tenant";
import { cancelBooking, setBookingOutcome, undoBookingOutcome } from "@/lib/bookings";
import { processRefunds } from "@/lib/mercadopago/deposits";

async function ownBooking(bookingId: string) {
  const { business, user } = await requireBusiness();
  const b = await db.booking.findFirst({ where: { id: bookingId, businessId: business.id }, select: { id: true } });
  if (!b) throw new Error("Turno no encontrado");
  return { business, user };
}

export async function cancelBookingAction(formData: FormData) {
  const id = String(formData.get("bookingId"));
  const { user } = await ownBooking(id);
  await cancelBooking({ bookingId: id, by: "business", userId: user.id });
  await processRefunds({ bookingId: id }).catch((err) => console.error("[mp] refund on cancel", err)); // si falla, reintenta el cron
  revalidatePath("/panel");
}

export async function markOutcomeAction(formData: FormData) {
  const id = String(formData.get("bookingId"));
  const outcome = formData.get("outcome") === "NO_SHOW" ? "NO_SHOW" : "COMPLETED";
  const { business } = await ownBooking(id);
  await setBookingOutcome(id, business.id, outcome);
  revalidatePath("/panel");
}

export async function markWhatsappRemindedAction(bookingId: string) {
  const { business } = await requireBusiness();
  await db.booking.updateMany({ where: { id: bookingId, businessId: business.id }, data: { whatsappRemindedAt: new Date() } });
  revalidatePath("/panel");
}

export async function undoOutcomeAction(formData: FormData) {
  const id = String(formData.get("bookingId"));
  const { business } = await ownBooking(id);
  await undoBookingOutcome(id, business.id);
  revalidatePath("/panel");
}
