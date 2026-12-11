import { verifyWebhookSignature } from "@/lib/mercadopago/api";
import { syncPaymentById } from "@/lib/mercadopago/deposits";

/**
 * Webhook de Mercado Pago (notification_url de cada preferencia, con ?b=<businessId>).
 * La firma se valida si hay MP_WEBHOOK_SECRET; igual nunca confiamos en el cuerpo:
 * se re-consulta el pago con el token del negocio y se cruza con external_reference.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const businessId = url.searchParams.get("b");
  const body = (await request.json().catch(() => ({}))) as { type?: string; topic?: string; action?: string; data?: { id?: string | number } };
  const type = body.type ?? body.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const dataId = String(body.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");

  const secret = process.env.MP_WEBHOOK_SECRET;
  if (secret) {
    const ok = verifyWebhookSignature({
      secret,
      signature: request.headers.get("x-signature"),
      requestId: request.headers.get("x-request-id"),
      dataId: url.searchParams.get("data.id") ?? dataId,
    });
    if (!ok) return new Response("Firma inválida", { status: 401 });
  }

  if (type !== "payment" || !businessId || !/^\d+$/.test(dataId)) return new Response("ok"); // otros eventos: ignorar
  try {
    await syncPaymentById(businessId, dataId);
  } catch (err) {
    console.error("[mp] webhook", dataId, err);
    return new Response("Error", { status: 500 }); // MP reintenta
  }
  return new Response("ok");
}
