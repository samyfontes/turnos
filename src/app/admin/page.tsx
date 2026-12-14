import { io } from "next/cache";
import { Suspense } from "react";
import { getAdminOverview, requireAdmin, type BillingState, type Health } from "@/lib/admin";
import { Card, PageSkeleton, ars } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { whatsappLink } from "@/lib/phone";
import { requestTime } from "@/lib/time";
import { cancelAction, extendTrialAction, markPaidAction, pauseAction, reactivateAction, setPriceAction } from "./actions";
import { ConfirmButton } from "./facturacion/forms";
import Link from "next/link";
import { db } from "@/lib/db";
import { LogoutButton } from "../panel/ajustes/logout-button";
import { BRAND_NAME } from "@/lib/brand";

export const metadata = { title: "Admin", robots: { index: false } };

const billingLabel: Record<BillingState, { text: string; cls: string }> = {
  TRIAL: { text: "Prueba", cls: "bg-amber-100 text-amber-800" },
  TRIAL_EXPIRED: { text: "Prueba vencida", cls: "bg-red-100 text-red-700" },
  ACTIVE: { text: "Paga", cls: "bg-emerald-100 text-emerald-800" },
  PAST_DUE: { text: "Pago vencido", cls: "bg-red-100 text-red-700" },
  CANCELLED: { text: "Baja", cls: "bg-neutral-200 text-neutral-600" },
  NONE: { text: "Sin suscripción", cls: "bg-neutral-200 text-neutral-600" },
};

const healthLabel: Record<Health, { text: string; cls: string }> = {
  SETUP: { text: "Sin configurar", cls: "bg-orange-100 text-orange-800" },
  NEW: { text: "Nuevo", cls: "bg-sky-100 text-sky-800" },
  COLD: { text: "Frío (sin turnos en 7 días)", cls: "bg-neutral-200 text-neutral-700" },
  ACTIVE: { text: "Usándolo", cls: "bg-emerald-100 text-emerald-800" },
};

const fmtDate = (d: Date) => new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "America/Argentina/Mendoza" }).format(d);

function ago(d: Date | null, now: number) {
  if (!d) return "nunca";
  const days = Math.floor((now - d.getTime()) / 86_400_000);
  return days === 0 ? "hoy" : days === 1 ? "ayer" : `hace ${days} días`;
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card className="p-3">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="text-xs text-neutral-400">{hint}</p>}
    </Card>
  );
}

async function AdminContent() {
  await io(); // lo que sigue (sesión, DB, reloj) es por request
  const admin = await requireAdmin();
  const [{ rows, totals }, ownBusiness] = await Promise.all([
    getAdminOverview(),
    db.membership.findFirst({ where: { userId: admin.id }, select: { business: { select: { name: true } } } }),
  ]);
  const now = requestTime();
  const appUrl = process.env.APP_URL ?? "";

  return (
    <div className="space-y-5">
      <div className="space-y-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-neutral-500">{admin.email}</p>
          <LogoutButton />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/facturacion" className="whitespace-nowrap rounded-full bg-neutral-900 px-4 py-2 font-medium text-white">
            Facturación
          </Link>
          {ownBusiness ? (
            <Link href="/panel" className="min-w-0 max-w-full truncate rounded-full border border-neutral-300 px-4 py-2 font-medium">
              Mi panel · {ownBusiness.business.name}
            </Link>
          ) : (
            <Link href="/onboarding" className="whitespace-nowrap rounded-full border border-neutral-300 px-4 py-2 font-medium">
              Crear negocio de prueba
            </Link>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Negocios" value={totals.businesses} hint={`${totals.trial} en prueba`} />
        <Stat label="Pagando" value={totals.paying} hint={totals.overdue ? `${totals.overdue} vencidos` : undefined} />
        <Stat label="Ingreso mensual" value={ars(totals.mrrArs)} />
        <Stat label="Turnos (7 días)" value={totals.bookings7d} hint={`${totals.public7d} online`} />
      </div>

      {rows.length === 0 && <Card className="text-center text-neutral-500">Todavía no hay negocios.</Card>}

      <ul className="space-y-3">
        {rows.map((r) => {
          const bl = billingLabel[r.billing];
          const hl = healthLabel[r.health];
          const urgentTrial = r.billing === "TRIAL" && (r.trialDaysLeft ?? 99) <= 3;
          return (
            <li key={r.id}>
              <Card className={`space-y-3 ${urgentTrial || r.billing === "PAST_DUE" || r.billing === "TRIAL_EXPIRED" ? "border-red-300" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <a href={`/${r.slug}`} target="_blank" className="font-semibold underline-offset-2 hover:underline">{r.name}</a>
                    <p className="truncate text-xs text-neutral-500">
                      {r.ownerEmails.join(", ")} · alta {fmtDate(r.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1 text-[11px] font-medium">
                    <span className={`rounded-full px-2 py-0.5 ${bl.cls}`}>
                      {bl.text}
                      {r.billing === "TRIAL" && ` · ${r.trialDaysLeft} ${r.trialDaysLeft === 1 ? "día" : "días"}`}
                      {r.billing === "ACTIVE" && r.currentPeriodEnd && ` hasta ${fmtDate(r.currentPeriodEnd)}`}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 ${hl.cls}`}>{hl.text}</span>
                    {!r.publicBooking.open && <span className="rounded-full bg-red-600 px-2 py-0.5 text-white">Página pausada</span>}
                    {r.publicBooking.open && r.publicBooking.pausesAt && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-700">Se pausa el {fmtDate(r.publicBooking.pausesAt)}</span>
                    )}
                    {r.mpConnected && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-800">MP</span>}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div><p className="text-lg font-bold tabular-nums">{r.bookings7d}</p><p className="text-neutral-500">turnos 7d</p></div>
                  <div><p className="text-lg font-bold tabular-nums">{r.bookings30d}</p><p className="text-neutral-500">turnos 30d</p></div>
                  <div><p className="text-lg font-bold tabular-nums">{r.public30d}</p><p className="text-neutral-500">online 30d</p></div>
                  <div><p className="text-lg font-bold tabular-nums">{r.noShow30d}</p><p className="text-neutral-500">faltas 30d</p></div>
                </div>

                <p className="text-xs text-neutral-600">
                  Último turno: {ago(r.lastBookingAt, now)} · {r.counts.customers} clientes · {r.counts.staff} prof. · {r.counts.services} servicios
                  {" · "}confirmaron {r.confirmed30d} · recordados {r.reminded30d} · cancelaron a tiempo {r.customerCancelled30d}
                  {r.deposits30d > 0 && <> · señas {r.deposits30d}</>}
                </p>
                {r.missing.length > 0 && <p className="text-xs text-orange-700">Le falta: {r.missing.join(", ")}</p>}

                <details className="text-sm">
                  <summary className="cursor-pointer text-neutral-500">Acciones · {ars(r.priceArs)}/mes</summary>
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <form action={markPaidAction}>
                      <input type="hidden" name="businessId" value={r.id} />
                      <input type="hidden" name="months" value={1} />
                      <SubmitButton variant="secondary" pendingText="…">Registrar pago (1 mes)</SubmitButton>
                    </form>
                    {(r.billing === "TRIAL" || r.billing === "TRIAL_EXPIRED") && (
                      <form action={extendTrialAction}>
                        <input type="hidden" name="businessId" value={r.id} />
                        <input type="hidden" name="days" value={7} />
                        <SubmitButton variant="secondary" pendingText="…">Extender prueba 7 días</SubmitButton>
                      </form>
                    )}
                    <form action={setPriceAction} className="flex items-end gap-2">
                      <input type="hidden" name="businessId" value={r.id} />
                      <label className="block">
                        <span className="label">Precio/mes</span>
                        <input className="field w-28" name="priceArs" inputMode="numeric" defaultValue={r.priceArs} />
                      </label>
                      <SubmitButton variant="ghost" pendingText="…">Guardar</SubmitButton>
                    </form>
                    {r.phone && (
                      <a
                        href={whatsappLink(r.phone, `Hola! Soy de ${BRAND_NAME}. ¿Cómo te viene funcionando la agenda en ${r.name}?`)}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl border border-neutral-300 px-3 py-2 font-medium"
                      >
                        WhatsApp
                      </a>
                    )}
                  </div>
                  {r.billing !== "NONE" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
                      {r.pausedByAdmin || r.billing === "CANCELLED" ? (
                        <form action={reactivateAction}>
                          <input type="hidden" name="businessId" value={r.id} />
                          <SubmitButton variant="secondary" pendingText="…">
                            {r.billing === "CANCELLED" ? "Reactivar (deshacer baja)" : "Reactivar (sacar pausa)"}
                          </SubmitButton>
                        </form>
                      ) : (
                        <form action={pauseAction}>
                          <input type="hidden" name="businessId" value={r.id} />
                          <ConfirmButton
                            message={`¿Pausar ya la página de ${r.name}? Sus clientes no van a poder reservar online hasta que la reactives o registres un pago.`}
                            className="rounded-xl border border-red-300 px-3 py-2 font-medium text-red-700"
                          >
                            Pausar página ya
                          </ConfirmButton>
                        </form>
                      )}
                      {r.billing !== "CANCELLED" && (
                        <form action={cancelAction}>
                          <input type="hidden" name="businessId" value={r.id} />
                          <ConfirmButton
                            message={`¿Dar de baja a ${r.name}? Su página deja de tomar turnos y queda como baja. No se borra nada: se puede reactivar.`}
                            className="rounded-xl px-3 py-2 font-medium text-red-700 underline"
                          >
                            Dar de baja
                          </ConfirmButton>
                        </form>
                      )}
                      {r.pausedByAdmin && r.billing !== "CANCELLED" && <span className="text-xs text-neutral-500">Pausada a mano.</span>}
                    </div>
                  )}
                </details>
              </Card>
            </li>
          );
        })}
      </ul>
      <p className="text-center text-xs text-neutral-400">{appUrl.replace(/^https?:\/\//, "")} · solo admins (ADMIN_EMAILS)</p>
    </div>
  );
}

export default function AdminPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
      <h1 className="mb-4 text-2xl font-bold">{BRAND_NAME} · Admin</h1>
      <Suspense fallback={<PageSkeleton />}>
        <AdminContent />
      </Suspense>
    </main>
  );
}
