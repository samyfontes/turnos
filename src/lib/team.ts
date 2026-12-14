import "server-only";
import { db } from "./db";
import { appUrl } from "./bookings";
import { sendEmailNow } from "./notifications/channels/email";
import { staffInviteEmail } from "./notifications/templates";
import { createInviteToken } from "./signed-links";

const INVITE_DAYS = 7;

export class TeamError extends Error {}

/**
 * Qué parte del negocio ve un usuario. `staffId: null` = todo (dueño, o barbero con "ver todo" habilitado).
 * Si no, solo los turnos de su ficha de barbero y los clientes que atendió.
 */
export type Scope = { staffId: string | null };

export const ALL: Scope = { staffId: null };

export function scopeFor(role: "OWNER" | "STAFF", ownStaffId: string | null, staffSeeAll: boolean): Scope {
  if (role === "OWNER" || staffSeeAll) return ALL;
  return { staffId: ownStaffId ?? "__sin_ficha__" }; // sin ficha vinculada no ve nada
}

/** Filtro de turnos para Prisma. */
export const bookingWhere = (s: Scope) => (s.staffId ? { staffId: s.staffId } : {});
/** Filtro de clientes: los que tienen al menos un turno con ese barbero. */
export const customerWhere = (s: Scope) => (s.staffId ? { bookings: { some: { staffId: s.staffId } } } : {});
/** ¿Puede actuar sobre turnos de este barbero? */
export const canUseStaff = (s: Scope, staffId: string) => !s.staffId || s.staffId === staffId;

/** Invita (o reinvita) a un barbero por email. Reemplaza invitaciones anteriores de esa ficha. */
export async function inviteStaff({ businessId, staffId, email, now = new Date() }: { businessId: string; staffId: string; email: string; now?: Date }) {
  const to = email.trim().toLowerCase();
  const staff = await db.staff.findFirst({ where: { id: staffId, businessId }, include: { business: { select: { name: true } } } });
  if (!staff) throw new TeamError("Profesional no encontrado");
  if (staff.userId) throw new TeamError(`${staff.name} ya tiene acceso`);
  const existing = await db.user.findUnique({ where: { email: to }, select: { memberships: { select: { businessId: true } } } });
  if (existing?.memberships.some((m) => m.businessId === businessId)) throw new TeamError("Ese email ya tiene acceso a tu negocio");
  // Por ahora cada cuenta es de un solo negocio
  if (existing && existing.memberships.length > 0) throw new TeamError("Ese email ya usa la app en otro negocio. Pedile otro email.");
  const taken = await db.staffInvite.findFirst({
    where: { businessId, email: to, acceptedAt: null, expiresAt: { gt: now }, staffId: { not: staffId } },
    include: { staff: { select: { name: true } } },
  });
  if (taken) throw new TeamError(`Ese email ya está invitado como ${taken.staff.name}`);

  const invite = await db.$transaction(async (tx) => {
    await tx.staffInvite.deleteMany({ where: { staffId, acceptedAt: null } });
    return tx.staffInvite.create({ data: { businessId, staffId, email: to, expiresAt: new Date(now.getTime() + INVITE_DAYS * 86_400_000) } });
  });
  await sendEmailNow({
    to,
    ...staffInviteEmail({ businessName: staff.business.name, staffName: staff.name, url: `${appUrl()}/invitacion/${createInviteToken(invite.id)}` }),
  });
  return invite;
}

export async function cancelInvite(businessId: string, staffId: string) {
  await db.staffInvite.deleteMany({ where: { businessId, staffId, acceptedAt: null } });
}

/**
 * Al entrar sin negocio: si tiene una invitación vigente para su email, se suma al equipo.
 * Solo con el email verificado (código por mail, o Google): si no, cualquiera podría crear una cuenta con
 * contraseña usando el email del invitado y colarse en el equipo. Devuelve true si se sumó.
 */
export async function acceptPendingInvite(user: { id: string; email: string; emailVerified: boolean }, now = new Date()) {
  if (!user.emailVerified) return false;
  const invite = await db.staffInvite.findFirst({
    where: { email: user.email.toLowerCase(), acceptedAt: null, expiresAt: { gt: now }, staff: { userId: null } },
    orderBy: { createdAt: "desc" },
  });
  if (!invite) return false;
  if (await db.membership.findFirst({ where: { userId: user.id } })) return false;
  await db.$transaction([
    db.membership.create({ data: { userId: user.id, businessId: invite.businessId, role: "STAFF" } }),
    db.staff.update({ where: { id: invite.staffId }, data: { userId: user.id } }),
    db.staffInvite.update({ where: { id: invite.id }, data: { acceptedAt: now } }),
  ]);
  return true;
}

/** Quita el acceso a la app. Sus turnos y su ficha quedan; deja de poder entrar en el momento. */
export async function revokeStaffAccess(businessId: string, staffId: string) {
  const staff = await db.staff.findFirst({ where: { id: staffId, businessId } });
  if (!staff) throw new TeamError("Profesional no encontrado");
  await db.$transaction(async (tx) => {
    if (staff.userId) {
      const m = await tx.membership.findUnique({ where: { userId_businessId: { userId: staff.userId, businessId } } });
      if (m?.role === "OWNER") throw new TeamError("No podés quitarle el acceso al dueño");
      await tx.membership.deleteMany({ where: { userId: staff.userId, businessId, role: "STAFF" } });
      await tx.staff.update({ where: { id: staffId }, data: { userId: null } });
    }
    await tx.staffInvite.deleteMany({ where: { staffId } });
  });
}
