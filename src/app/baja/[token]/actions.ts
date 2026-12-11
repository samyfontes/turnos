"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { clientIp, consume, LIMITS } from "@/lib/rate-limit";
import { verifyUnsubscribeToken } from "@/lib/signed-links";

/** Con botón (no al abrir el link): los antivirus de email abren links solos y darían de baja sin querer. */
export async function setReminderOptOut(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const customerId = verifyUnsubscribeToken(token);
  if (!customerId) return;
  if (!(await consume(`unsub:ip:${await clientIp()}`, LIMITS.managePerIp)).allowed) return;
  const optOut = formData.get("optOut") === "1";
  await db.customer.update({ where: { id: customerId }, data: { emailOptOutAt: optOut ? new Date() : null } });
  revalidatePath(`/baja/${token}`);
}
