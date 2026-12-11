import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/tenant";
import { formatRanges } from "@/lib/hours";
import { localDateOf, addDays, weekdayName } from "@/lib/time";
import { Card, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { addStaff, addTimeOff, closeHoliday, removeClosure, removeTimeOff, toggleStaff } from "./actions";
import { ClosureForm } from "./closure-form";
import { upcomingClosures } from "@/lib/closures";
import { upcomingHolidays } from "@/lib/holidays";
import { formatDateTime, formatTime } from "@/lib/time";
import Link from "next/link";
import { HoursForm } from "./hours-form";

export const metadata = { title: "Equipo y horarios" };

// Semana arrancando el lunes
const ORDER = [1, 2, 3, 4, 5, 6, 0];

async function EquipoPageContent() {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business } = await requireBusiness();
  const tz = business.timezone;
  const now = new Date();
  const today = localDateOf(now, tz);
  const closures = await upcomingClosures(business.id, now);
  const closedDays = new Set<string>();
  for (const c of closures) {
    // Días cerrados enteros (para no ofrecer de nuevo ese feriado)
    for (let d = localDateOf(c.startsAt, tz); d < localDateOf(c.endsAt, tz); d = addDays(d, 1)) closedDays.add(d);
  }
  const holidays = upcomingHolidays(today, 120).filter((h) => !closedDays.has(h.date)).slice(0, 6);
  /** "lun 08/12" o "24/12 desde 14:00" según sea día entero o parcial */
  const describe = (c: { startsAt: Date; endsAt: Date }) => {
    const sameMidnight = (d: Date) => formatTime(d, tz) === "00:00";
    const fromDay = localDateOf(c.startsAt, tz);
    const lastDay = sameMidnight(c.endsAt) ? addDays(localDateOf(c.endsAt, tz), -1) : localDateOf(c.endsAt, tz);
    const fmt = (d: string) => d.split("-").reverse().slice(0, 2).join("/");
    const days = fromDay === lastDay ? fmt(fromDay) : `${fmt(fromDay)} → ${fmt(lastDay)}`;
    const hours = [
      !sameMidnight(c.startsAt) ? `desde las ${formatTime(c.startsAt, tz)}` : "",
      !sameMidnight(c.endsAt) ? `hasta las ${formatTime(c.endsAt, tz)}` : "",
    ].filter(Boolean).join(" ");
    return hours ? `${days} ${hours}` : days;
  };
  const staff = await db.staff.findMany({
    where: { businessId: business.id },
    orderBy: [{ active: "desc" }, { sortOrder: "asc" }],
    include: {
      workingHours: { orderBy: { startMinute: "asc" } },
      timeOff: { where: { endsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" } },
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Equipo y horarios" subtitle="Quién atiende y cuándo. Para turno partido: 09:00-13:00, 16:00-20:00" />
      <Card>
        <h2 className="font-semibold">Feriados y cierres del local</h2>
        <p className="mb-3 text-sm text-neutral-500">Esos días nadie puede reservar, con ningún barbero.</p>
        {closures.length > 0 && (
          <ul className="mb-4 space-y-2 text-sm">
            {closures.map((c) => (
              <li key={c.id} className="rounded-lg bg-neutral-50 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    <span className="font-medium">🔒 {describe(c)}</span>
                    {c.reason && <span className="text-neutral-500"> · {c.reason}</span>}
                  </span>
                  <form action={removeClosure}>
                    <input type="hidden" name="id" value={c.id} />
                    <button className="text-xs text-red-700 underline">Quitar</button>
                  </form>
                </div>
                {c.bookings.length > 0 && (
                  <div className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900">
                    <p className="font-medium">
                      ⚠️ {c.bookings.length === 1 ? "Ya hay 1 turno" : `Ya hay ${c.bookings.length} turnos`} en este cierre. No se cancelan solos: movelos o cancelalos.
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {c.bookings.map((b) => (
                        <li key={b.id}>
                          {formatDateTime(b.startsAt, tz)} · {b.customer.name} ·{" "}
                          <Link href={`/panel/turnos/${b.id}/mover`} className="underline">Mover</Link>
                          {" · "}
                          <Link href={`/panel?fecha=${localDateOf(b.startsAt, tz)}`} className="underline">Ver en agenda</Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {holidays.length > 0 && (
          <div className="mb-4">
            <p className="mb-1.5 text-xs font-medium text-neutral-500">Próximos feriados: tocá para cerrar ese día</p>
            <div className="flex flex-wrap gap-2">
              {holidays.map((h) => (
                <form key={h.date} action={closeHoliday}>
                  <input type="hidden" name="date" value={h.date} />
                  <input type="hidden" name="reason" value={h.name} />
                  <button className="rounded-full border border-neutral-300 px-3 py-1 text-xs hover:border-neutral-500">
                    {h.date.split("-").reverse().slice(0, 2).join("/")} · {h.name}
                  </button>
                </form>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-neutral-400">Los feriados trasladables y los puentes cambian cada año: cargalos abajo.</p>
          </div>
        )}
        <ClosureForm today={today} />
      </Card>
      {staff.map((s) => (
        <Card key={s.id} className={s.active ? "" : "opacity-60"}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">{s.name} {!s.active && <span className="text-xs font-normal">(inactivo)</span>}</h2>
            <form action={toggleStaff}>
              <input type="hidden" name="id" value={s.id} />
              <button className="text-sm text-neutral-500 underline">{s.active ? "Desactivar" : "Activar"}</button>
            </form>
          </div>
          <HoursForm
            staffId={s.id}
            days={ORDER.map((d) => ({
              weekday: d,
              name: weekdayName(d),
              value: formatRanges(s.workingHours.filter((h) => h.weekday === d)),
            }))}
          />
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <h3 className="mb-2 text-sm font-semibold">Francos y vacaciones</h3>
            {s.timeOff.length > 0 && (
              <ul className="mb-3 space-y-1 text-sm">
                {s.timeOff.map((t) => {
                  const from = localDateOf(t.startsAt, tz);
                  const to = addDays(localDateOf(t.endsAt, tz), -1);
                  return (
                    <li key={t.id} className="flex items-center justify-between rounded-lg bg-neutral-50 px-2 py-1">
                      <span>{from === to ? from : `${from} → ${to}`}{t.reason ? ` · ${t.reason}` : ""}</span>
                      <form action={removeTimeOff}>
                        <input type="hidden" name="id" value={t.id} />
                        <button className="text-xs text-red-700 underline">Quitar</button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}
            <form action={addTimeOff} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <input type="hidden" name="staffId" value={s.id} />
              <input className="field" type="date" name="from" required aria-label="Desde" />
              <input className="field" type="date" name="to" aria-label="Hasta" />
              <input className="field" name="reason" placeholder="Motivo (opcional)" />
              <SubmitButton variant="secondary">Bloquear</SubmitButton>
            </form>
          </div>
        </Card>
      ))}
      <Card>
        <h2 className="mb-3 font-semibold">Sumar profesional</h2>
        <form action={addStaff} className="flex gap-2">
          <input className="field" name="name" required placeholder="Nombre" />
          <SubmitButton>Agregar</SubmitButton>
        </form>
        <p className="mt-2 text-xs text-neutral-500">Arranca con todos los servicios y horario martes a sábado; ajustalo después.</p>
      </Card>
    </div>
  );
}

export default function EquipoPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EquipoPageContent />
    </Suspense>
  );
}
