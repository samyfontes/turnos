import { verifyBookingToken } from "@/lib/signed-links";
import { db } from "@/lib/db";
import { syncPaymentById } from "@/lib/mercadopago/deposits";
import { appUrl } from "@/lib/bookings";

/**
 * Vuelta del cliente desde Checkout Pro (back_urls). Mercado Pago agrega payment_id, status, etc.
 * No confiamos en esos parámetros: re-consultamos el pago a la API antes de confirmar nada.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("t") ?? "";
  const bookingId = verifyBookingToken(token);
  if (!bookingId) return new Response("Link inválido", { status: 400 });
  const booking = await db.booking.findUnique({ where: { id: bookingId }, select: { businessId: true } });
  if (!booking) return new Response("Turno no encontrado", { status: 404 });

  const paymentId = url.searchParams.get("payment_id") ?? url.searchParams.get("collection_id");
  let pago = url.searchParams.get("status") === "approved" ? "procesando" : "fallo";
  if (paymentId && /^\d+$/.test(paymentId)) {
    try {
      const { payment } = await syncPaymentById(booking.businessId, paymentId);
      if (payment?.external_reference === bookingId) {
        pago = payment.status === "approved" ? "ok" : payment.status === "rejected" || payment.status === "cancelled" ? "fallo" : "procesando";
      }
    } catch (err) {
      console.error("[mp] return", bookingId, err);
    }
  } else if (!paymentId) {
    pago = "volvio"; // cerró el checkout sin pagar
  }
  return Response.redirect(`${appUrl()}/t/${token}?nuevo=1&pago=${pago}`, 303);
}
