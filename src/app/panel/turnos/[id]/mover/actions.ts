"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireBusiness } from "@/lib/tenant";
import { BookingError, rescheduleBooking } from "@/lib/bookings";
import { DATE_RE, hhmmToMinute, localToUtc } from "@/lib/time";

export type MoveState = { error?: string } | undefined;

const schema = z.object({
  bookingId: z.string().min(1),
  staffId: z.string().min(1, "Elegí quién atiende"),
  date: z.string().regex(DATE_RE, "Fecha inválida"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Elegí un horario"),
  notify: z.string().optional(),
});

export async function moveBookingAction(_: MoveState, formData: FormData): Promise<MoveState> {
  const { business } = await requireBusiness();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  try {
    await rescheduleBooking({
      bookingId: d.bookingId,
      businessId: business.id,
      staffId: d.staffId,
      startsAt: localToUtc(d.date, hhmmToMinute(d.time), business.timezone),
      notifyCustomer: d.notify === "on",
    });
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  redirect(`/panel?fecha=${d.date}`);
}
