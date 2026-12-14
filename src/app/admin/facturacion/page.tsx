import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Card, PageSkeleton, ars } from "@/components/ui";
import { requireAdmin } from "@/lib/admin";
import { BRAND_NAME } from "@/lib/brand";
import { whatsappLink } from "@/lib/phone";
import {
  getBillingOverview,
  nextPeriod,
  PERIOD_RE,
  periodLabel,
  periodOf,
  previousPeriod,
  statementNumber,
  statementUrl,
  type Line,
} from "@/lib/statements";
import { localDateOf } from "@/lib/time";
import { generateAction, generateAllAction, markPaidStatementAction, markSentAction, unmarkPaidAction, voidAction } from "./actions";
import { ConfirmButton, PlanForm, SendEmailButton } from "./forms";

export const metadata = { title: "Facturación", robots: { index: false } };

const TZ = "America/Argentina/Mendoza";
const statusLabel = {
  DRAFT: { text: "Borrador", cls: "bg-neutral-200 text-neutral-700" },
  SENT: { text: "Enviada", cls: "bg-amber-100 text-amber-800" },
  PAID: { text: "Pagada", cls: "bg-emerald-100 text-emerald-800" },
  VOID: { text: "Anulada", cls: "bg-neutral-100 text-neutral-400 line-through" },
} as const;
const planLabel = { FIXED: "Fijo", PER_BOOKING: "Por turno" } as const;

function Metric({ label, value, strong }: { label: string; value: number | string; strong?: boolean }) {
  return (
    <div className="rounded-lg bg-neutral-50 px-2 py-1.5">
      <p className={`tabular-nums ${strong ? "text-lg font-bold" : "font-semibold"}`}>{value}</p>
      <p className="text-[11px] leading-tight text-neutral-500">{label}</p>
    </div>
  );
}

function Lines({ lines }: { lines: Line[] }) {
  return (
    <ul className="space-y-0.5 text-xs text-neutral-600">
      {lines.map((l, i) => (
        <li key={i} className="flex justify-between gap-2">
          <span>
            {l.label}
            {l.qty > 1 && ` × ${l.qty}`}
            {l.detail && <span className="text-neutral-400"> · {l.detail}</span>}
          </span>
          <span className="tabular-nums">{l.amountArs < 0 ? `−${ars(-l.amountArs)}` : ars(l.amountArs)}</span>
        </li>
      ))}
    </ul>
  );
}

async function FacturacionContent({ searchParams }: PageProps<"/admin/facturacion">) {
  await io();
  await requireAdmin();
  const sp = await searchParams;
  const current = periodOf(new Date());
  // Por defecto, el mes pasado (es el que se cobra); se puede mirar el actual en curso
  const period = typeof sp.mes === "string" && PERIOD_RE.test(sp.mes) ? sp.mes : previousPeriod(current);
  const { rows, totals } = await getBillingOverview(period);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/admin/facturacion?mes=${previousPeriod(period)}`} className="rounded-lg px-3 py-2 text-lg hover:bg-neutral-100" aria-label="Mes anterior">‹</Link>
        <div className="text-center">
          <p className="text-lg font-bold capitalize">{periodLabel(period)}</p>
          <p className="text-xs text-neutral-500">{period === current ? "mes en curso: los números todavía cambian" : period > current ? "mes futuro" : "mes cerrado"}</p>
        </div>
        <Link href={`/admin/facturacion?mes=${nextPeriod(period)}`} className="rounded-lg px-3 py-2 text-lg hover:bg-neutral-100" aria-label="Mes siguiente">›</Link>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Card className="p-3"><p className="text-xs text-neutral-500">A cobrar</p><p className="text-2xl font-bold tabular-nums">{ars(totals.toCharge)}</p></Card>
        <Card className="p-3"><p className="text-xs text-neutral-500">Cobrado</p><p className="text-2xl font-bold tabular-nums text-emerald-700">{ars(totals.paid)}</p></Card>
        <Card className="p-3"><p className="text-xs text-neutral-500">Enviado sin pagar</p><p className="text-2xl font-bold tabular-nums text-amber-700">{ars(totals.pending)}</p></Card>
        <Card className="p-3"><p className="text-xs text-neutral-500">Turnos online</p><p className="text-2xl font-bold tabular-nums">{totals.online}</p><p className="text-xs text-neutral-400">{totals.emails} emails</p></Card>
      </div>

      {period < current && (
        <form action={generateAllAction} className="flex items-center justify-between gap-3">
          <input type="hidden" name="period" value={period} />
          <span className="text-xs text-neutral-500">Crea o recalcula los borradores (no toca las enviadas ni pagadas)</span>
          <button className="shrink-0 whitespace-nowrap rounded-lg bg-neutral-900 px-3 py-2 text-sm font-medium text-white">Generar todas</button>
        </form>
      )}

      {rows.length === 0 && <Card className="text-center text-neutral-500">Todavía no hay negocios.</Card>}

      <ul className="space-y-3">
        {rows.map(({ sub, business, usage: u, charges, alt, statement: st }) => {
          const frozen = st && st.status !== "DRAFT" && st.status !== "VOID";
          const total = frozen ? st.totalArs : charges.totalArs;
          const lines = (frozen ? (st.lines as unknown as Line[]) : charges.lines) ?? [];
          const url = st ? statementUrl(st.id) : null;
          const owner = business.memberships[0]?.user.email;
          const diff = alt.totalArs - charges.totalArs;
          return (
            <li key={business.id}>
              <Card className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <a href={`/${business.slug}`} target="_blank" className="font-semibold hover:underline">{business.name}</a>
                    <p className="break-words text-xs text-neutral-500">
                      Plan {planLabel[sub.plan]}
                      {sub.plan === "FIXED" ? ` · ${ars(sub.priceArs)}/mes` : ` · ${ars(sub.perBookingArs)}/turno`}
                      {sub.discountPct > 0 && ` · ${sub.discountPct}% off`}
                      {owner && ` · ${owner}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xl font-bold tabular-nums">{ars(total)}</p>
                    {st ? (
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${statusLabel[st.status].cls}`}>
                        {statementNumber(st.number)} · {statusLabel[st.status].text}
                      </span>
                    ) : (
                      <span className="text-[11px] text-neutral-400">sin liquidación</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center sm:grid-cols-6">
                  <Metric label="turnos online" value={u.online} strong />
                  <Metric label="cargados a mano" value={u.manual} />
                  <Metric label="emails enviados" value={u.emails} />
                  <Metric label="WhatsApp (botón)" value={u.whatsappManual} />
                  <Metric label="WhatsApp auto" value={u.whatsappAuto} />
                  <Metric label="faltas / vinieron" value={`${u.noShows} / ${u.completed}`} />
                </div>
                {u.deposits > 0 && <p className="text-xs text-neutral-500">Señas cobradas: {u.deposits} ({ars(u.depositsArs)})</p>}

                <Lines lines={lines} />
                <p className="text-xs text-neutral-400">
                  Con plan {planLabel[alt.plan].toLowerCase()} pagaría {ars(alt.totalArs)}
                  {diff !== 0 && ` (${diff > 0 ? "+" : "−"}${ars(Math.abs(diff))})`}
                </p>

                <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3 text-xs">
                  {(!st || st.status === "DRAFT" || st.status === "VOID") && (
                    <form action={generateAction}>
                      <input type="hidden" name="businessId" value={business.id} />
                      <input type="hidden" name="period" value={period} />
                      <button className="rounded-md bg-neutral-900 px-2 py-1 font-medium text-white">{st && st.status === "DRAFT" ? "Recalcular" : "Generar liquidación"}</button>
                    </form>
                  )}
                  {st && st.status !== "VOID" && url && (
                    <>
                      <a href={url} target="_blank" className="rounded-md border border-neutral-300 px-2 py-1 font-medium">Ver</a>
                      {st.status !== "PAID" && <SendEmailButton statementId={st.id} />}
                      {business.phone && st.status !== "PAID" && (
                        <a
                          href={whatsappLink(business.phone, `Hola! Te paso el resumen de ${BRAND_NAME} de ${periodLabel(period)}: ${ars(st.totalArs)}. Detalle y datos para pagar: ${url}`)}
                          target="_blank"
                          className="rounded-md border border-neutral-300 px-2 py-1 font-medium"
                        >
                          WhatsApp
                        </a>
                      )}
                      {st.status === "DRAFT" && (
                        <form action={markSentAction}>
                          <input type="hidden" name="statementId" value={st.id} />
                          <button className="rounded-md border border-neutral-300 px-2 py-1 font-medium">Marcar enviada</button>
                        </form>
                      )}
                      {st.status !== "PAID" && (
                        <form action={markPaidStatementAction} title="Extiende la suscripción un mes">
                          <input type="hidden" name="statementId" value={st.id} />
                          <ConfirmButton
                            message={`¿Marcar como pagada la liquidación de ${business.name} por ${ars(st.totalArs)}?${st.totalArs > 0 ? " Se le suma un mes a su suscripción." : ""}`}
                            className="rounded-md border border-emerald-300 px-2 py-1 font-medium text-emerald-800"
                          >
                            Marcar pagada
                          </ConfirmButton>
                        </form>
                      )}
                      {st.status === "PAID" && st.paidAt && (
                        <>
                          <span className="text-emerald-700">Pagó el {localDateOf(st.paidAt, TZ).split("-").reverse().join("/")}</span>
                          <form action={unmarkPaidAction}>
                            <input type="hidden" name="statementId" value={st.id} />
                            <ConfirmButton
                              message={`¿Deshacer el pago de ${business.name}? La liquidación vuelve a "${st.sentAt ? "Enviada" : "Borrador"}" y se le saca el mes que se le había sumado.`}
                              className="px-1 text-neutral-400 underline"
                            >
                              Deshacer pago
                            </ConfirmButton>
                          </form>
                        </>
                      )}
                      {st.status !== "PAID" && (
                        <form action={voidAction}>
                          <input type="hidden" name="statementId" value={st.id} />
                          <ConfirmButton message={`¿Anular la liquidación de ${business.name}? Después podés generarla de nuevo.`} className="px-1 text-neutral-400 underline">
                            Anular
                          </ConfirmButton>
                        </form>
                      )}
                    </>
                  )}
                </div>

                <details className="text-sm">
                  <summary className="cursor-pointer text-xs text-neutral-500">Editar plan</summary>
                  <div className="mt-3">
                    <PlanForm
                      v={{
                        businessId: business.id,
                        plan: sub.plan,
                        priceArs: sub.priceArs,
                        perBookingArs: sub.perBookingArs,
                        includedBookings: sub.includedBookings,
                        capArs: sub.capArs,
                        whatsappAutoArs: sub.whatsappAutoArs,
                        discountPct: sub.discountPct,
                        discountUntil: sub.discountUntil ? localDateOf(sub.discountUntil, TZ) : "",
                      }}
                    />
                  </div>
                </details>
              </Card>
            </li>
          );
        })}
      </ul>
      <p className="text-center text-xs text-neutral-400">
        Turno online = reservado por el link ese mes (sin señas no pagadas). Los cancelados se muestran pero no se cobran. La liquidación no es la factura legal: emitila en ARCA por el total.
      </p>
    </div>
  );
}

export default function FacturacionPage(props: PageProps<"/admin/facturacion">) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Facturación</h1>
        <Link href="/admin" className="text-sm text-neutral-500 underline">← Negocios</Link>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <FacturacionContent {...props} />
      </Suspense>
    </main>
  );
}
