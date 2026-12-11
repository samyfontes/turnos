"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/tenant";

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  durationMinutes: z.coerce.number().int().min(5).max(600),
  priceArs: z.coerce.number().int().min(0).max(10_000_000),
  depositArs: z.coerce.number().int().min(0).max(10_000_000),
  description: z.string().trim().max(500).optional(),
});

function parse(formData: FormData) {
  const data = schema.parse({
    name: formData.get("name"),
    durationMinutes: formData.get("durationMinutes"),
    priceArs: String(formData.get("priceArs") ?? "").replace(/\D/g, ""),
    depositArs: String(formData.get("depositArs") ?? "").replace(/\D/g, "") || "0",
    description: formData.get("description") || undefined,
  });
  const staffIds = formData.getAll("staffIds").map(String);
  // La seña nunca supera el precio (si el precio es 0, no se limita: "reservá con $X")
  if (data.priceArs > 0) data.depositArs = Math.min(data.depositArs, data.priceArs);
  return { data, staffIds };
}

async function validStaffIds(businessId: string, ids: string[]) {
  const rows = await db.staff.findMany({ where: { businessId, id: { in: ids } }, select: { id: true } });
  return rows.map((r) => r.id);
}

export async function createService(formData: FormData) {
  const { business } = await requireOwner();
  const { data, staffIds } = parse(formData);
  const ids = await validStaffIds(business.id, staffIds);
  await db.service.create({
    data: { ...data, businessId: business.id, staff: { create: ids.map((staffId) => ({ staffId })) } },
  });
  revalidatePath("/panel/servicios");
}

export async function updateService(formData: FormData) {
  const { business } = await requireOwner();
  const id = String(formData.get("id"));
  const { data, staffIds } = parse(formData);
  const ids = await validStaffIds(business.id, staffIds);
  await db.$transaction(async (tx) => {
    const res = await tx.service.updateMany({ where: { id, businessId: business.id }, data });
    if (res.count === 0) throw new Error("Servicio no encontrado");
    await tx.staffService.deleteMany({ where: { serviceId: id } });
    await tx.staffService.createMany({ data: ids.map((staffId) => ({ staffId, serviceId: id })) });
  });
  revalidatePath("/panel/servicios");
}

export async function toggleService(formData: FormData) {
  const { business } = await requireOwner();
  const id = String(formData.get("id"));
  const svc = await db.service.findFirst({ where: { id, businessId: business.id } });
  if (!svc) throw new Error("Servicio no encontrado");
  await db.service.update({ where: { id }, data: { active: !svc.active } });
  revalidatePath("/panel/servicios");
}
