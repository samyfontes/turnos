import "server-only";
import { db } from "./db";
import { DEMO_SLUGS, isDemoSite } from "./demo";
import { saveAccount } from "./mercadopago/accounts";
import { getMe } from "./mercadopago/api";

/**
 * Sitio de demo: los negocios de demo quedan conectados a la cuenta vendedora de prueba de Mercado Pago
 * (MP_TEST_ACCESS_TOKEN), así la seña se puede mostrar con una tarjeta de prueba. Lo llama el cron.
 */
export async function connectDemoMercadoPago() {
  const token = process.env.MP_TEST_ACCESS_TOKEN;
  if (!isDemoSite() || !token) return 0;
  const missing = await db.business.findMany({ where: { slug: { in: DEMO_SLUGS }, mpAccount: null }, select: { id: true } });
  if (missing.length === 0) return 0;
  const me = await getMe(token);
  for (const b of missing) await saveAccount(b.id, { access_token: token, user_id: me.id, live_mode: false });
  return missing.length;
}
