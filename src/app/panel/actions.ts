"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/tenant";
import { cancelBooking, setBookingOutcome } from "@/lib/bookings";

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
  revalidatePath("/panel");
}

export async function markOutcomeAction(formData: FormData) {
  const id = String(formData.get("bookingId"));
  const outcome = formData.get("outcome") === "NO_SHOW" ? "NO_SHOW" : "COMPLETED";
  const { business } = await ownBooking(id);
  await setBookingOutcome(id, business.id, outcome);
  revalidatePath("/panel");
}
