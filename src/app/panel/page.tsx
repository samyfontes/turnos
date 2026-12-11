import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/tenant";
import { addDays, DATE_RE, formatTime, localDateOf, localToUtc, requestTime } from "@/lib/time";
import { whatsappLink } from "@/lib/phone";
import { Alert, Card, LinkButton, ars } from "@/components/ui";
import { cancelBookingAction, markOutcomeAction, undoOutcomeAction } from "./actions";
import { ShareLink } from "./share-link";
import { RemindButton } from "./remind-button";
import { manageUrl, pendingOutcomes } from "@/lib/bookings";
import { bookingWhere } from "@/lib/team";
import { whatsappReminderText } from "@/lib/notifications/templates";

export const metadata = { title: "Agenda" };

const statusLabel = {
  HOLD: { text: "Esperando seña", cls: "bg-amber-100 text-amber-800" },
  CONFIRMED: { text: "Confirmado", cls: "bg-emerald-100 text-emerald-800" },
  COMPLETED: { text: "Atendido", cls: "bg-neutral-100 text-neutral-600" },
  NO_SHOW: { text: "No vino", cls: "bg-red-100 text-red-700" },
  CANCELLED: { text: "Cancelado", cls: "bg-neutral-100 text-neutral-400 line-through" },
} as const;

function dayLabel(date: string, today: string) {
  if (date === today) return "Hoy";
  if (date === addDays(today, 1)) return "Mañana";
  if (date === addDays(today, -1)) return "Ayer";
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

async function AgendaPageContent({ searchParams }: PageProps<"/panel">) {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business, scope } = await requireBusiness();
  const mine = bookingWhere(scope); // el barbero sin "ver todo" ve solo sus turnos
  const sp = await searchParams;
  const tz = business.timezone;
  const today = localDateOf(new Date(), tz);
  const date = typeof sp.fecha === "string" && DATE_RE.test(sp.fecha) ? sp.fecha : today;
  const from = localToUtc(date, 0, tz);
  const to = localToUtc(addDays(date, 1), 0, tz);

  const tomorrow = addDays(today, 1);
  const [bookings, staffCount, tomorrowPending, unmarked] = await Promise.all([
    db.booking.findMany({
      where: { businessId: business.id, ...mine, startsAt: { gte: from, lt: to } },
      include: { customer: true, service: true, staff: true },
      orderBy: [{ startsAt: "asc" }],
    }),
    db.staff.count({ where: { businessId: business.id, active: true } }),
    // Para el aviso "mañana tenés N sin confirmar" (solo mirando hoy)
    date === today
      ? db.booking.count({
          where: {
            businessId: business.id,
            ...mine,
            status: "CONFIRMED",
            customerConfirmedAt: null,
            whatsappRemindedAt: null,
            startsAt: { gte: localToUtc(tomorrow, 0, tz), lt: localToUtc(addDays(tomorrow, 1), 0, tz) },
          },
        })
      : Promise.resolve(0),
    // Para el aviso "tenés N turnos de días anteriores sin marcar si vinieron"
    pendingOutcomes(business.id, localToUtc(today, 0, tz), scope.staffId),
  ]);
  const now = requestTime();
  // Un HOLD vencido ya no ocupa el horario aunque el cron todavía no lo haya liberado
  const expiredHold = (b: (typeof bookings)[number]) => b.status === "HOLD" && (!b.holdExpiresAt || b.holdExpiresAt.getTime() <= now);
  const active = bookings.filter((b) => b.status !== "CANCELLED" && !expiredHold(b));
  const cancelled = bookings.filter((b) => b.status === "CANCELLED" || expiredHold(b));
  const publicUrl = `${process.env.APP_URL ?? ""}/${business.slug}`;

  return (
    <div className="space-y-4">
      {sp.bienvenida && (
        <Alert kind="ok">
          ¡Listo! Ya tenés tu página de turnos. Revisá <Link className="underline" href="/panel/servicios">servicios</Link> y{" "}
          <Link className="underline" href="/panel/equipo">horarios</Link>, y compartí el link.
        </Alert>
      )}

      <ShareLink url={publicUrl} businessName={business.name} />

      {unmarked.count > 0 && unmarked.oldest && (
        <Link
          href={`/panel?fecha=${localDateOf(unmarked.oldest, tz)}`}
          className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <span>
            ✍️ Tenés <strong>{unmarked.count} {unmarked.count === 1 ? "turno" : "turnos"}</strong> de días anteriores sin marcar si{" "}
            {unmarked.count === 1 ? "vino" : "vinieron"}. Marcalos así sabés cuántas faltas tenés.
          </span>
          <span className="shrink-0 font-semibold">Marcar ›</span>
        </Link>
      )}

      {tomorrowPending > 0 && (
        <Link href={`/panel?fecha=${tomorrow}`} className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <span>
            📲 Mañana tenés <strong>{tomorrowPending} {tomorrowPending === 1 ? "turno" : "turnos"}</strong> sin confirmar. Mandales un recordatorio.
          </span>
          <span className="shrink-0 font-semibold">Ver ›</span>
        </Link>
      )}

      <div className="flex items-center justify-between gap-2">
        <Link href={`/panel?fecha=${addDays(date, -1)}`} className="rounded-lg px-3 py-2 text-lg hover:bg-neutral-100" aria-label="Día anterior">‹</Link>
        <div className="text-center">
          <p className="font-bold capitalize">{dayLabel(date, today)}</p>
          <p className="text-xs text-neutral-500">
            {active.length} {active.length === 1 ? "turno" : "turnos"}
            {date !== today && (
              <>
                {" · "}
                <Link href="/panel" className="underline">ir a hoy</Link>
              </>
            )}
          </p>
        </div>
        <Link href={`/panel?fecha=${addDays(date, 1)}`} className="rounded-lg px-3 py-2 text-lg hover:bg-neutral-100" aria-label="Día siguiente">›</Link>
      </div>

      {active.length === 0 ? (
        <Card className="py-10 text-center">
          <p className="text-neutral-500">No hay turnos este día.</p>
          <LinkButton href={`/panel/turnos/nuevo?fecha=${date}`} variant="secondary" className="mt-3">Cargar un turno</LinkButton>
        </Card>
      ) : (
        <ul className="space-y-2">
          {active.map((b) => {
            const st = statusLabel[b.status];
            // Desde la hora de inicio ya se puede marcar si vino; antes, recordar / mover / cancelar
            const started = b.startsAt.getTime() <= now;
            return (
              <li key={b.id}>
                <Card className="flex gap-3">
                  <div className="w-14 shrink-0 text-center">
                    <p className="text-lg font-bold tabular-nums">{formatTime(b.startsAt, tz)}</p>
                    <p className="text-xs text-neutral-400 tabular-nums">{formatTime(b.endsAt, tz)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/panel/clientes/${b.customer.id}`} className="truncate font-semibold hover:underline">{b.customer.name}</Link>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>{st.text}</span>
                      {b.depositArs > 0 && b.status !== "HOLD" && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">Seña {ars(b.depositArs)} ✓</span>
                      )}
                      {b.status === "HOLD" && b.holdExpiresAt && (
                        <span className="text-[11px] text-amber-700">hasta las {formatTime(b.holdExpiresAt, tz)}</span>
                      )}
                      {b.whatsappRemindedAt && b.status === "CONFIRMED" && !b.customerConfirmedAt && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">📲 Recordado</span>
                      )}
                      {b.customerConfirmedAt && b.status === "CONFIRMED" && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">✓ Confirmó asistencia</span>
                      )}
                    </div>
                    <p className="text-sm text-neutral-600">
                      {b.service.name} · {ars(b.priceArs)}
                      {staffCount > 1 && !scope.staffId && <> · con {b.staff.name}</>}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {b.status === "CONFIRMED" && !started && !b.customerConfirmedAt && (
                        <RemindButton
                          bookingId={b.id}
                          reminded={Boolean(b.whatsappRemindedAt)}
                          href={whatsappLink(
                            b.customer.phone,
                            whatsappReminderText({
                              customerName: b.customer.name,
                              businessName: business.name,
                              serviceName: b.service.name,
                              staffName: b.staff.name,
                              startsAt: b.startsAt.toISOString(),
                              timezone: tz,
                              manageUrl: manageUrl(b.id),
                            }),
                          )}
                        />
                      )}
                      <a href={whatsappLink(b.customer.phone, `Hola ${b.customer.name}! Te escribo de ${business.name} por tu turno de las ${formatTime(b.startsAt, tz)}.`)} target="_blank" className="rounded-md border border-neutral-300 px-2 py-1 font-medium">
                        WhatsApp
                      </a>
                      {b.status === "CONFIRMED" && started && (
                        <>
                          <form action={markOutcomeAction}>
                            <input type="hidden" name="bookingId" value={b.id} />
                            <input type="hidden" name="outcome" value="COMPLETED" />
                            <button className="rounded-md border border-neutral-300 px-2 py-1 font-medium">Vino ✓</button>
                          </form>
                          <form action={markOutcomeAction}>
                            <input type="hidden" name="bookingId" value={b.id} />
                            <input type="hidden" name="outcome" value="NO_SHOW" />
                            <button className="rounded-md border border-red-200 px-2 py-1 font-medium text-red-700">No vino</button>
                          </form>
                        </>
                      )}
                      {(b.status === "COMPLETED" || b.status === "NO_SHOW") && (
                        <form action={undoOutcomeAction}>
                          <input type="hidden" name="bookingId" value={b.id} />
                          <button className="px-1 py-1 text-neutral-400 underline">Deshacer</button>
                        </form>
                      )}
                      {b.status === "CONFIRMED" && !started && (
                        <Link href={`/panel/turnos/${b.id}/mover`} className="rounded-md border border-neutral-300 px-2 py-1 font-medium">
                          Mover
                        </Link>
                      )}
                      {b.status === "CONFIRMED" && !started && (
                        <form action={cancelBookingAction} title={b.depositArs > 0 ? "Se le devuelve la seña al cliente" : undefined}>
                          <input type="hidden" name="bookingId" value={b.id} />
                          <button className="rounded-md border border-red-200 px-2 py-1 font-medium text-red-700">Cancelar</button>
                        </form>
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {cancelled.length > 0 && (
        <details className="text-sm text-neutral-500">
          <summary className="cursor-pointer">{cancelled.length} cancelado(s)</summary>
          <ul className="mt-2 space-y-1">
            {cancelled.map((b) => (
              <li key={b.id} className="line-through">
                {formatTime(b.startsAt, tz)} · {b.customer.name} · {b.service.name}
                {(b.status === "HOLD" || b.cancelledBy === "system:hold_expired") && " (no pagó la seña)"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export default function AgendaPage(props: PageProps<"/panel">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AgendaPageContent {...props} />
    </Suspense>
  );
}
