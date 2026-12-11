import { verifyBookingToken } from "@/lib/signed-links";
import { DepositError, startDepositCheckout } from "@/lib/mercadopago/deposits";
import { appUrl } from "@/lib/bookings";
import { clientIp, consume, LIMITS } from "@/lib/rate-limit";

/** "Pagar la seña" desde la página del turno: reusa el link de pago abierto o crea uno. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const bookingId = verifyBookingToken(token);
  if (!bookingId) return new Response("Link inválido", { status: 400 });
  const limit = await consume(`pay:ip:${await clientIp()}`, LIMITS.payPerIp);
  if (!limit.allowed) return new Response("Demasiados intentos. Probá en un rato.", { status: 429, headers: { "Retry-After": String(limit.retryAfter ?? 60) } });
  try {
    return Response.redirect(await startDepositCheckout(bookingId), 303);
  } catch (err) {
    if (!(err instanceof DepositError)) console.error("[mp] pay", bookingId, err);
    return Response.redirect(`${appUrl()}/t/${token}?pago=fallo`, 303);
  }
}
