"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cancelBusiness, extendTrial, markPaid, pauseBusiness, reactivateBusiness, requireAdmin, setPrice } from "@/lib/admin";

const id = z.string().min(1);

export async function markPaidAction(formData: FormData) {
  await requireAdmin();
  await markPaid(id.parse(formData.get("businessId")), z.coerce.number().int().min(1).max(12).parse(formData.get("months") ?? 1));
  revalidatePath("/admin");
}

export async function extendTrialAction(formData: FormData) {
  await requireAdmin();
  await extendTrial(id.parse(formData.get("businessId")), z.coerce.number().int().min(1).max(60).parse(formData.get("days") ?? 7));
  revalidatePath("/admin");
}

export async function setPriceAction(formData: FormData) {
  await requireAdmin();
  const price = z.coerce.number().int().min(0).max(1_000_000).parse(String(formData.get("priceArs") ?? "").replace(/\D/g, ""));
  await setPrice(id.parse(formData.get("businessId")), price);
  revalidatePath("/admin");
}

export async function pauseAction(formData: FormData) {
  await requireAdmin();
  await pauseBusiness(id.parse(formData.get("businessId")));
  revalidatePath("/admin");
}

export async function cancelAction(formData: FormData) {
  await requireAdmin();
  await cancelBusiness(id.parse(formData.get("businessId")));
  revalidatePath("/admin");
}

export async function reactivateAction(formData: FormData) {
  await requireAdmin();
  await reactivateBusiness(id.parse(formData.get("businessId")));
  revalidatePath("/admin");
}
