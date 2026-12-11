import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton, ars } from "@/components/ui";
import { billingPaymentInfo, BRAND_NAME, CONTACT_EMAIL } from "@/lib/brand";
import { db } from "@/lib/db";
import { verifyStatementToken } from "@/lib/signed-links";
import { periodLabel, statementNumber, type Line, type Usage } from "@/lib/statements";
import { localDateOf } from "@/lib/time";
import { PrintButton } from "./print-button";

export const metadata = { title: "Resumen mensual", robots: { index: false } };

const TZ = "America/Argentina/Mendoza";
const fmt = (d: Date) => localDateOf(d, TZ).split("-").reverse().join("/");

async function LiquidacionContent({ params }: PageProps<"/liquidacion/[token]">) {
  await io();
  const { token } = await params;
  const id = verifyStatementToken(token);
  if (!id) notFound();
  const st = await db.statement.findUnique({ where: { id }, include: { business: { select: { name: true, address: true } } } });
  if (!st || st.status === "VOID") notFound();
  const lines = st.lines as unknown as Line[];
  const m = st.metrics as unknown as Usage;
  const pay = billingPaymentInfo();
  const paid = st.status === "PAID";

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-5 py-8 print:py-0">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-bold">{BRAND_NAME}</p>
          <p className="text-xs text-neutral-500">{CONTACT_EMAIL}</p>
        </div>
        <div className="text-right text-sm">
          <p className="font-semibold">{statementNumber(st.number)}</p>
          <p className="text-neutral-500">Emitido {fmt(st.createdAt)}</p>
        </div>
      </div>

      <h1 className="mt-6 text-2xl font-bold">Resumen de <span className="capitalize">{periodLabel(st.period)}</span></h1>
      <p className="text-neutral-600">
        {st.business.name}
        {st.business.address && <span className="text-neutral-400"> · {st.business.address}</span>}
      </p>

      {paid && (
        <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">✓ Pagado{st.paidAt ? ` el ${fmt(st.paidAt)}` : ""}. ¡Gracias!</p>
      )}

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">Tu mes</h2>
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {[
            ["Turnos online", m.online],
            ["Cargados a mano", m.manual],
            ["Emails enviados", m.emails],
            ["Recordatorios WhatsApp", m.whatsappManual + m.whatsappAuto],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-neutral-200 px-3 py-2">
              <p className="text-lg font-bold tabular-nums">{value}</p>
              <p className="text-xs text-neutral-500">{label}</p>
            </div>
          ))}
        </div>
        {(m.deposits > 0 || m.completed > 0) && (
          <p className="mt-2 text-xs text-neutral-500">
            {[
              m.completed > 0 && `${m.completed} ${m.completed === 1 ? "cliente atendido" : "clientes atendidos"}`,
              m.noShows > 0 && `${m.noShows} ${m.noShows === 1 ? "faltó" : "faltaron"}`,
              m.deposits > 0 && `${m.deposits} ${m.deposits === 1 ? "seña cobrada" : "señas cobradas"} (${ars(m.depositsArs)}) directo en tu Mercado Pago`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">Detalle</h2>
        <table className="w-full text-sm">
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} className="border-b border-neutral-100 align-top">
                <td className="py-2 pr-2">
                  <p>{l.label}</p>
                  {l.detail && <p className="text-xs text-neutral-500">{l.detail}</p>}
                </td>
                <td className="whitespace-nowrap py-2 text-right text-xs text-neutral-500 tabular-nums">
                  {l.qty > 1 && `${l.qty} × ${ars(l.unitArs)}`}
                </td>
                <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{l.amountArs < 0 ? `−${ars(-l.amountArs)}` : ars(l.amountArs)}</td>
              </tr>
            ))}
            <tr>
              <td className="pt-3 font-semibold">Total</td>
              <td />
              <td className="pt-3 text-right text-xl font-bold tabular-nums">{ars(st.totalArs)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {!paid && st.totalArs > 0 && (
        <section className="mt-6 rounded-xl bg-neutral-900 p-5 text-white print:border print:border-neutral-300 print:bg-white print:text-neutral-900">
          <h2 className="font-semibold">Cómo pagar</h2>
          <p className="mt-1 text-sm text-neutral-300 print:text-neutral-600">Vence el {fmt(st.dueAt)}. Transferí {ars(st.totalArs)} a:</p>
          <dl className="mt-3 space-y-1 text-sm">
            {pay.alias && <div className="flex gap-2"><dt className="text-neutral-400">Alias</dt><dd className="font-mono font-semibold">{pay.alias}</dd></div>}
            {pay.cbu && <div className="flex gap-2"><dt className="text-neutral-400">CBU/CVU</dt><dd className="font-mono">{pay.cbu}</dd></div>}
            {pay.holder && <div className="flex gap-2"><dt className="text-neutral-400">Titular</dt><dd>{pay.holder}</dd></div>}
            {!pay.alias && !pay.cbu && <p className="text-neutral-300">Te pasamos los datos por WhatsApp.</p>}
          </dl>
          {pay.paymentLink && (
            <a href={pay.paymentLink} target="_blank" className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-sm font-semibold text-neutral-900 print:hidden">
              Pagar con Mercado Pago
            </a>
          )}
          <p className="mt-3 text-xs text-neutral-400">Cuando pagues, mandanos el comprobante y te enviamos la factura.</p>
        </section>
      )}

      <div className="mt-6 flex items-center justify-between text-xs text-neutral-400">
        <span>Este resumen no es una factura. La factura se emite por separado.</span>
        <PrintButton />
      </div>
    </main>
  );
}

export default function LiquidacionPage(props: PageProps<"/liquidacion/[token]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LiquidacionContent {...props} />
    </Suspense>
  );
}
