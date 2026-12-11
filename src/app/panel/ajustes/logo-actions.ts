"use server";
import { revalidatePath, updateTag } from "next/cache";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/tenant";

export type LogoState = { error?: string; ok?: boolean } | undefined;

const MAX_BYTES = 300_000; // el navegador lo achica a 256 px; esto es solo un tope

/** Detecta el formato por los primeros bytes (no confiar en el mime que manda el navegador). */
function sniff(buf: Buffer): string | null {
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

export async function uploadLogo(_: LogoState, formData: FormData): Promise<LogoState> {
  const { business } = await requireOwner();
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí una imagen" };
  if (file.size > MAX_BYTES) return { error: "La imagen es muy pesada" };
  const data = Buffer.from(await file.arrayBuffer());
  const mime = sniff(data);
  if (!mime) return { error: "Formato no soportado (usá JPG o PNG)" };
  const now = new Date();
  await db.$transaction([
    db.businessLogo.upsert({ where: { businessId: business.id }, create: { businessId: business.id, data, mime }, update: { data, mime } }),
    db.business.update({ where: { id: business.id }, data: { logoUpdatedAt: now } }),
  ]);
  updateTag(`business:${business.slug}`);
  revalidatePath("/panel", "layout");
  return { ok: true };
}

export async function removeLogo() {
  const { business } = await requireOwner();
  await db.$transaction([
    db.businessLogo.deleteMany({ where: { businessId: business.id } }),
    db.business.update({ where: { id: business.id }, data: { logoUpdatedAt: null } }),
  ]);
  updateTag(`business:${business.slug}`);
  revalidatePath("/panel", "layout");
}
