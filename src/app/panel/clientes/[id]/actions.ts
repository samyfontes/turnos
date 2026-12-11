"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/tenant";
import { customerWhere } from "@/lib/team";

export type CustomerState = { error?: string; ok?: boolean } | undefined;

const schema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Poné el nombre").max(80),
  email: z.string().trim().email("Email inválido").max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(1000, "Las notas pueden tener hasta 1000 caracteres").optional(),
});

/** Nombre, email y notas privadas. El teléfono no se edita: es la clave del cliente en el negocio. */
export async function updateCustomerAction(_: CustomerState, formData: FormData): Promise<CustomerState> {
  const { business, scope } = await requireBusiness();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const res = await db.customer.updateMany({
    where: { id: d.id, businessId: business.id, ...customerWhere(scope) },
    data: { name: d.name, email: d.email ? d.email.toLowerCase() : null, notes: d.notes || null },
  });
  if (res.count === 0) return { error: "Cliente no encontrado" };
  revalidatePath(`/panel/clientes/${d.id}`);
  return { ok: true };
}
