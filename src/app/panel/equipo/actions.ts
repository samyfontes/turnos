"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireBusiness, requireOwner } from "@/lib/tenant";
import { cancelInvite, inviteStaff, revokeStaffAccess, TeamError } from "@/lib/team";
import { consume, LIMITS } from "@/lib/rate-limit";
import { addDays, DATE_RE, localToUtc } from "@/lib/time";
import { parseRanges } from "@/lib/hours";
import { ClosureError, createClosure } from "@/lib/closures";

export type HoursState = { error?: string; ok?: boolean } | undefined;

export async function saveHours(_: HoursState, formData: FormData): Promise<HoursState> {
  const { business } = await requireOwner();
  const staffId = String(formData.get("staffId"));
  const staff = await db.staff.findFirst({ where: { id: staffId, businessId: business.id } });
  if (!staff) return { error: "Profesional no encontrado" };
  try {
    const rows: { staffId: string; weekday: number; startMinute: number; endMinute: number }[] = [];
    for (let weekday = 0; weekday < 7; weekday++) {
      for (const r of parseRanges(String(formData.get(`day${weekday}`) ?? ""))) rows.push({ staffId, weekday, ...r });
    }
    await db.$transaction([
      db.workingHours.deleteMany({ where: { staffId } }),
      db.workingHours.createMany({ data: rows }),
    ]);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Error al guardar" };
  }
  revalidatePath("/panel/equipo");
  return { ok: true };
}

export async function addStaff(formData: FormData) {
  const { business } = await requireOwner();
  const name = z.string().trim().min(1).max(40).parse(formData.get("name"));
  const services = await db.service.findMany({ where: { businessId: business.id, active: true }, select: { id: true } });
  const count = await db.staff.count({ where: { businessId: business.id } });
  await db.staff.create({
    data: {
      businessId: business.id,
      name,
      sortOrder: count,
      services: { create: services.map((s) => ({ serviceId: s.id })) },
      workingHours: {
        create: [2, 3, 4, 5, 6].flatMap((weekday) => [
          { weekday, startMinute: 540, endMinute: 780 },
          { weekday, startMinute: 960, endMinute: 1200 },
        ]),
      },
    },
  });
  revalidatePath("/panel/equipo");
}

export async function toggleStaff(formData: FormData) {
  const { business } = await requireOwner();
  const id = String(formData.get("id"));
  const s = await db.staff.findFirst({ where: { id, businessId: business.id } });
  if (!s) throw new Error("Profesional no encontrado");
  if (s.active) {
    const others = await db.staff.count({ where: { businessId: business.id, active: true, id: { not: id } } });
    if (others === 0) throw new Error("Tiene que quedar al menos un profesional activo");
  }
  await db.staff.update({ where: { id }, data: { active: !s.active } });
  revalidatePath("/panel/equipo");
}

/** Francos: el dueño para cualquiera; el barbero, solo los suyos. */
async function canEditTimeOff(staffId: string) {
  const ctx = await requireBusiness();
  if (!ctx.isOwner && ctx.ownStaff?.id !== staffId) throw new Error("Solo podés bloquear tus propios horarios");
  return ctx;
}

export async function addTimeOff(formData: FormData) {
  const staffId = String(formData.get("staffId"));
  const { business } = await canEditTimeOff(staffId);
  const staff = await db.staff.findFirst({ where: { id: staffId, businessId: business.id } });
  if (!staff) throw new Error("Profesional no encontrado");
  const from = String(formData.get("from"));
  const to = String(formData.get("to") || from);
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || to < from) throw new Error("Fechas inválidas");
  await db.timeOff.create({
    data: {
      staffId,
      startsAt: localToUtc(from, 0, business.timezone),
      endsAt: localToUtc(addDays(to, 1), 0, business.timezone),
      reason: String(formData.get("reason") || "") || null,
    },
  });
  revalidatePath("/panel/equipo");
}

export async function removeTimeOff(formData: FormData) {
  const { business, isOwner, ownStaff } = await requireBusiness();
  const id = String(formData.get("id"));
  await db.timeOff.deleteMany({ where: { id, staff: { businessId: business.id }, ...(isOwner ? {} : { staffId: ownStaff?.id ?? "-" }) } });
  revalidatePath("/panel/equipo");
}

// ───────────── Cierres del local (feriados, vacaciones) ─────────────

export type ClosureState = { error?: string; ok?: boolean } | undefined;

const closureSchema = z.object({
  from: z.string().regex(DATE_RE, "Elegí desde qué día"),
  to: z.string().regex(DATE_RE).optional().or(z.literal("")),
  fromTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  toTime: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("")),
  reason: z.string().trim().max(80).optional(),
});

export async function addClosure(_: ClosureState, formData: FormData): Promise<ClosureState> {
  const { business } = await requireOwner();
  const parsed = closureSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const to = d.to || d.from;
  if (to < d.from) return { error: "El \"hasta\" no puede ser antes del \"desde\"" };
  try {
    await createClosure({ businessId: business.id, timezone: business.timezone, from: d.from, to, fromTime: d.fromTime || null, toTime: d.toTime || null, reason: d.reason });
  } catch (e) {
    if (e instanceof ClosureError) return { error: e.message };
    throw e;
  }
  revalidatePath("/panel/equipo");
  return { ok: true };
}

/** Botón rápido de feriado: cierra el día entero. Idempotente (no duplica si ya está cerrado ese día). */
export async function closeHoliday(formData: FormData) {
  const { business } = await requireOwner();
  const date = String(formData.get("date"));
  if (!DATE_RE.test(date)) throw new Error("Fecha inválida");
  const start = localToUtc(date, 0, business.timezone);
  const exists = await db.businessClosure.count({ where: { businessId: business.id, startsAt: { lte: start }, endsAt: { gte: localToUtc(addDays(date, 1), 0, business.timezone) } } });
  if (!exists) await createClosure({ businessId: business.id, timezone: business.timezone, from: date, to: date, reason: String(formData.get("reason") || "Feriado") });
  revalidatePath("/panel/equipo");
}

export async function removeClosure(formData: FormData) {
  const { business } = await requireOwner();
  await db.businessClosure.deleteMany({ where: { id: String(formData.get("id")), businessId: business.id } });
  revalidatePath("/panel/equipo");
}

// ───────────── Acceso de los barberos a la app ─────────────

export type InviteState = { error?: string; ok?: string } | undefined;

export async function inviteAction(_: InviteState, formData: FormData): Promise<InviteState> {
  const { business } = await requireOwner();
  const email = z.string().trim().email("Poné un email válido").max(120).safeParse(formData.get("email"));
  if (!email.success) return { error: email.error.issues[0].message };
  if (!(await consume(`invite:${business.id}`, LIMITS.invitesPerBusiness)).allowed) return { error: "Mandaste muchas invitaciones hoy. Probá mañana." };
  try {
    await inviteStaff({ businessId: business.id, staffId: String(formData.get("staffId")), email: email.data });
  } catch (e) {
    if (e instanceof TeamError) return { error: e.message };
    throw e;
  }
  revalidatePath("/panel/equipo");
  return { ok: `Listo, le mandamos la invitación a ${email.data.toLowerCase()}.` };
}

export async function cancelInviteAction(formData: FormData) {
  const { business } = await requireOwner();
  await cancelInvite(business.id, String(formData.get("staffId")));
  revalidatePath("/panel/equipo");
}

export async function revokeAccessAction(formData: FormData) {
  const { business } = await requireOwner();
  await revokeStaffAccess(business.id, String(formData.get("staffId")));
  revalidatePath("/panel/equipo");
}

export async function setStaffSeeAllAction(formData: FormData) {
  const { business } = await requireOwner();
  await db.business.update({ where: { id: business.id }, data: { staffSeeAll: formData.get("seeAll") === "1" } });
  revalidatePath("/panel/equipo");
}
