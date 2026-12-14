"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/tenant";
import { normalizeArPhone } from "@/lib/phone";
import { RESERVED_SLUGS, slugify } from "@/lib/slug";
import { normalizeInstagram } from "@/lib/social";

export type SettingsState = { error?: string; ok?: boolean } | undefined;

const schema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().min(3, "El link necesita al menos 3 letras").max(40),
  phone: z.string().trim().optional(),
  address: z.string().trim().max(120).optional(),
  instagram: z.string().trim().max(100).optional(),
  description: z.string().trim().max(280, "La descripción puede tener hasta 280 letras").optional(),
  minNoticeMinutes: z.coerce.number().int().min(0).max(7 * 24 * 60),
  maxDaysAhead: z.coerce.number().int().min(1).max(180),
  cancelUntilHours: z.coerce.number().int().min(0).max(72),
  slotStepMinutes: z.coerce.number().int().refine((n) => [5, 10, 15, 20, 30, 60].includes(n), "Intervalo inválido"),
});

export async function saveSettings(_: SettingsState, formData: FormData): Promise<SettingsState> {
  const { business } = await requireOwner();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const slug = slugify(d.slug);
  if (slug.length < 3 || RESERVED_SLUGS.has(slug)) return { error: "Ese link no está disponible" };
  const taken = await db.business.findFirst({ where: { slug, id: { not: business.id } }, select: { id: true } });
  if (taken) return { error: "Ese link ya lo usa otro negocio" };
  const instagram = d.instagram ? normalizeInstagram(d.instagram) : null;
  if (d.instagram && !instagram) return { error: "El Instagram no parece válido (poné tu usuario, ej. @tunegocio)" };
  const phone = d.phone ? normalizeArPhone(d.phone) : null;
  if (d.phone && !phone) return { error: "El teléfono no parece válido" };

  await db.business.update({
    where: { id: business.id },
    data: { ...d, slug, phone, instagram, address: d.address || null, description: d.description || null },
  });
  updateTag(`business:${business.slug}`);
  if (slug !== business.slug) updateTag(`business:${slug}`);
  revalidatePath("/panel", "layout");
  return { ok: true };
}

const flag = (fd: FormData, k: string) => fd.get(k) === "on";

/** Avisos por email que el negocio puede apagar. */
export async function saveEmailPrefs(_: SettingsState, formData: FormData): Promise<SettingsState> {
  const { business } = await requireOwner();
  await db.business.update({
    where: { id: business.id },
    data: {
      emailReminders: flag(formData, "emailReminders"),
      emailConfirmations: flag(formData, "emailConfirmations"),
      ownerEmailAlerts: flag(formData, "ownerEmailAlerts"),
    },
  });
  revalidatePath("/panel/ajustes");
  return { ok: true };
}
