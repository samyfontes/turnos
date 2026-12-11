"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/tenant";
import { canUseStaff } from "@/lib/team";
import { BookingError, createBooking } from "@/lib/bookings";
import { DATE_RE, hhmmToMinute, localToUtc } from "@/lib/time";

export type ManualState = { error?: string } | undefined;

const schema = z.object({
  serviceId: z.string().min(1, "Elegí un servicio"),
  staffId: z.string().min(1, "Elegí quién atiende"),
  date: z.string().regex(DATE_RE, "Fecha inválida"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Hora inválida"),
  name: z.string().trim().min(1, "Poné el nombre del cliente"),
  phone: z.string().trim().min(6, "Poné el teléfono del cliente"),
  email: z.string().trim().email("Email inválido").optional().or(z.literal("")),
  notes: z.string().trim().max(300).optional(),
});

export async function createManualBooking(_: ManualState, formData: FormData): Promise<ManualState> {
  const { business, scope } = await requireBusiness();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const staff = await db.staff.findFirst({ where: { id: d.staffId, businessId: business.id } });
  if (!staff || !canUseStaff(scope, staff.id)) return { error: "Profesional no encontrado" };

  try {
    await createBooking({
      businessId: business.id,
      serviceId: d.serviceId,
      staffId: d.staffId,
      startsAt: localToUtc(d.date, hhmmToMinute(d.time), business.timezone),
      customer: { name: d.name, phone: d.phone, email: d.email || null },
      source: "MANUAL",
      notes: d.notes || null,
    });
  } catch (e) {
    if (e instanceof BookingError)
      return { error: e.code === "SLOT_TAKEN" ? `${staff.name} ya tiene un turno que se pisa con ese horario.` : e.message };
    throw e;
  }
  redirect(`/panel?fecha=${d.date}`);
}
