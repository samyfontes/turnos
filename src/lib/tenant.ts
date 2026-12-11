import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "./db";
import { requireUser } from "./auth";
import { isAdminEmail } from "./admin";
import { acceptPendingInvite, scopeFor } from "./team";

/** Usuario logueado + su negocio. Redirige a login u onboarding si falta algo. */
const findMembership = (userId: string) =>
  db.membership.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { business: { include: { subscription: true } } },
  });

export const requireBusiness = cache(async () => {
  const user = await requireUser();
  let membership = await findMembership(user.id);
  // Barbero invitado que entra por primera vez: se suma al equipo
  if (!membership && (await acceptPendingInvite(user))) membership = await findMembership(user.id);
  // El dueño del sistema (ADMIN_EMAILS) sin barbería propia va a su tablero, no a "creá tu barbería"
  if (!membership) redirect(isAdminEmail(user.email) ? "/admin" : "/onboarding");
  const business = membership.business;
  const ownStaff = await db.staff.findFirst({ where: { businessId: business.id, userId: user.id }, select: { id: true, name: true } });
  return {
    user,
    business,
    role: membership.role,
    isOwner: membership.role === "OWNER",
    /** Su ficha de barbero (el dueño también suele tener una) */
    ownStaff,
    /** Qué turnos y clientes ve y puede tocar */
    scope: scopeFor(membership.role, ownStaff?.id ?? null, business.staffSeeAll),
    isAdmin: isAdminEmail(user.email),
  };
});

/** Para páginas solo del dueño: el barbero vuelve a la agenda. */
export async function requireOwnerPage() {
  const ctx = await requireBusiness();
  if (!ctx.isOwner) redirect("/panel");
  return ctx;
}

/** Para server actions: misma verificación, y solo dueños pueden configurar. */
export async function requireOwner() {
  const ctx = await requireBusiness();
  if (ctx.role !== "OWNER") throw new Error("Solo el dueño puede hacer esto");
  return ctx;
}
