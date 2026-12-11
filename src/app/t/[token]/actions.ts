"use server";
import { redirect } from "next/navigation";
import { BookingError, cancelBooking, confirmAttendance } from "@/lib/bookings";
import { verifyBookingToken } from "@/lib/signed-links";
import { processRefunds } from "@/lib/mercadopago/deposits";
import { clientIp, consume, LIMITS, RateLimitError } from "@/lib/rate-limit";

export type ManageState = { error?: string } | undefined;

export async function manageBooking(_: ManageState, formData: FormData): Promise<ManageState> {
  const token = String(formData.get("token"));
  const bookingId = verifyBookingToken(token);
  if (!bookingId) return { error: "Link inválido" };
  const limit = await consume(`manage:ip:${await clientIp()}`, LIMITS.managePerIp);
  if (!limit.allowed) return { error: new RateLimitError(limit.retryAfter ?? 60).message };
  try {
    if (formData.get("op") === "cancel") {
      await cancelBooking({ bookingId, by: "customer" });
      await processRefunds({ bookingId }).catch((err) => console.error("[mp] refund on cancel", err)); // si falla, reintenta el cron
    }
    else await confirmAttendance(bookingId);
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  redirect(`/t/${token}`);
}
