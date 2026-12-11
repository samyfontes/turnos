"use server";
import { redirect } from "next/navigation";
import { BookingError, cancelBooking, confirmAttendance } from "@/lib/bookings";
import { verifyBookingToken } from "@/lib/signed-links";

export type ManageState = { error?: string } | undefined;

export async function manageBooking(_: ManageState, formData: FormData): Promise<ManageState> {
  const token = String(formData.get("token"));
  const bookingId = verifyBookingToken(token);
  if (!bookingId) return { error: "Link inválido" };
  try {
    if (formData.get("op") === "cancel") await cancelBooking({ bookingId, by: "customer" });
    else await confirmAttendance(bookingId);
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  redirect(`/t/${token}`);
}
