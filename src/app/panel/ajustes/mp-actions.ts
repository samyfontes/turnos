"use server";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/tenant";
import { disconnectAccount, saveAccount } from "@/lib/mercadopago/accounts";
import { getMe } from "@/lib/mercadopago/api";

export async function disconnectMp() {
  const { business } = await requireOwner();
  await disconnectAccount(business.id);
  revalidatePath("/panel/ajustes");
}

/** Solo desarrollo: conecta la cuenta de prueba vendedora (MP_TEST_ACCESS_TOKEN) sin pasar por OAuth. */
export async function connectTestMp() {
  const token = process.env.MP_TEST_ACCESS_TOKEN;
  if (process.env.NODE_ENV === "production" || !token) throw new Error("No disponible");
  const { business } = await requireOwner();
  const me = await getMe(token);
  await saveAccount(business.id, { access_token: token, user_id: me.id, live_mode: false });
  revalidatePath("/panel/ajustes");
}
