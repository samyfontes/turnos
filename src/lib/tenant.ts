import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "./db";
import { requireUser } from "./auth";
import { isAdminEmail } from "./admin";

/** Usuario logueado + su negocio. Redirige a login u onboarding si falta algo. */
export const requireBusiness = cache(async () => {
  const user = await requireUser();
  const membership = await db.membership.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    include: { business: { include: { subscription: true } } },
  });
  // El dueño del sistema (ADMIN_EMAILS) sin barbería propia va a su tablero, no a "creá tu barbería"
  if (!membership) redirect(isAdminEmail(user.email) ? "/admin" : "/onboarding");
  return { user, business: membership.business, role: membership.role, isAdmin: isAdminEmail(user.email) };
});

/** Para server actions: misma verificación, y solo dueños pueden configurar. */
export async function requireOwner() {
  const ctx = await requireBusiness();
  if (ctx.role !== "OWNER") throw new Error("Solo el dueño puede hacer esto");
  return ctx;
}
