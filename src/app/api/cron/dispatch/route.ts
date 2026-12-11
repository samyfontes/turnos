import { releaseExpiredHolds } from "@/lib/bookings";
import { dispatchDue } from "@/lib/notifications/dispatcher";
import { processRefunds, reconcileHeldDeposits } from "@/lib/mercadopago/deposits";

/** Vercel Cron (o cualquier scheduler) cada 5 min. Protegido con CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  // Orden importa: primero rescatar señas pagadas cuyo webhook se perdió, después liberar lo vencido.
  const depositsConfirmed = await reconcileHeldDeposits();
  const released = await releaseExpiredHolds();
  const refunded = await processRefunds();
  const result = await dispatchDue();
  return Response.json({ depositsConfirmed, released, refunded, ...result });
}
