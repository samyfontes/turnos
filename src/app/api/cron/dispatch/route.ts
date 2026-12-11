import { releaseExpiredHolds } from "@/lib/bookings";
import { dispatchDue } from "@/lib/notifications/dispatcher";

/** Vercel Cron (o cualquier scheduler) cada 5 min. Protegido con CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const released = await releaseExpiredHolds();
  const result = await dispatchDue();
  return Response.json({ released, ...result });
}
