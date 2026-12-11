import { Card, ars } from "@/components/ui";
import { db } from "@/lib/db";
import { billingState } from "@/lib/billing";
import { periodLabel, statementNumber, statementUrl } from "@/lib/statements";
import { localDateOf } from "@/lib/time";

const TZ = "America/Argentina/Mendoza";
const fmt = (d: Date) => localDateOf(d, TZ).split("-").reverse().join("/");

/** "Tu plan y pagos": qué plan tiene, hasta cuándo, y sus resúmenes mensuales. Solo lo ve el dueño. */
export async function PlanCard({ businessId, now }: { businessId: string; now: Date }) {
  const [sub, statements] = await Promise.all([
    db.subscription.findUnique({ where: { businessId } }),
    db.statement.findMany({ where: { businessId, status: { in: ["SENT", "PAID"] } }, orderBy: { period: "desc" }, take: 12 }),
  ]);
  if (!sub) return null;
  const state = billingState(sub, now);
  const plan =
    sub.plan === "FIXED"
      ? `${ars(sub.priceArs)} por mes`
      : `${ars(sub.perBookingArs)} por turno reservado online${sub.includedBookings ? ` (los primeros ${sub.includedBookings} del mes, gratis)` : ""}${(sub.capArs ?? sub.priceArs) > 0 ? `, con tope de ${ars(sub.capArs ?? sub.priceArs)} por mes` : ""}`;
  return (
    <Card>
      <h2 className="font-semibold">Tu plan y pagos</h2>
      <p className="mt-1 text-sm text-neutral-600">{plan}.</p>
      {sub.discountPct > 0 && (!sub.discountUntil || sub.discountUntil > now) && (
        <p className="text-sm text-emerald-700">
          Tenés {sub.discountPct}% de descuento{sub.discountUntil ? ` hasta el ${fmt(sub.discountUntil)}` : ""}.
        </p>
      )}
      <p className="mt-1 text-xs text-neutral-500">
        {state === "TRIAL" && `Estás en la prueba gratis hasta el ${fmt(sub.trialEndsAt)}.`}
        {state === "ACTIVE" && sub.currentPeriodEnd && `Al día hasta el ${fmt(sub.currentPeriodEnd)}.`}
        {(state === "PAST_DUE" || state === "TRIAL_EXPIRED") && "Tenés un pago pendiente."}
      </p>
      {statements.length > 0 && (
        <ul className="mt-3 divide-y divide-neutral-100 text-sm">
          {statements.map((s) => (
            <li key={s.id}>
              <a href={statementUrl(s.id)} target="_blank" className="flex items-center justify-between gap-2 py-2 hover:underline">
                <span className="capitalize">
                  {periodLabel(s.period)} <span className="text-xs normal-case text-neutral-400">{statementNumber(s.number)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums">{ars(s.totalArs)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${s.status === "PAID" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                    {s.status === "PAID" ? "Pagado" : "A pagar"}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
