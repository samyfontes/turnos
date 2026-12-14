import { releaseExpiredHolds } from "@/lib/bookings";
import { dispatchDue } from "@/lib/notifications/dispatcher";
import { processRefunds, reconcileHeldDeposits } from "@/lib/mercadopago/deposits";
import { purgeRateLimits } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { maybeResetDemo } from "@/lib/demo";
import { connectDemoMercadoPago } from "@/lib/demo-site";

/** Disparado cada 15 min por Vercel Schedules (o cualquier cron que haga GET con el header). Protegido con CRON_SECRET. */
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
  const rateLimitsPurged = await purgeRateLimits();
  // De madrugada, una vez por día: la demo vuelve a tener la agenda alrededor de hoy
  const demoBookings = await maybeResetDemo(db).catch((e) => (console.error("demo reset", e), null));
  const demoMp = await connectDemoMercadoPago().catch((e) => (console.error("demo mp", e), null));
  return Response.json({ depositsConfirmed, released, refunded, rateLimitsPurged, demoBookings, demoMp, ...result });
}
