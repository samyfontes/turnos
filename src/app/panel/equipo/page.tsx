import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/tenant";
import { formatRanges } from "@/lib/hours";
import { localDateOf, addDays, weekdayName } from "@/lib/time";
import { Card, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { addStaff, addTimeOff, removeTimeOff, toggleStaff } from "./actions";
import { HoursForm } from "./hours-form";

export const metadata = { title: "Equipo y horarios" };

// Semana arrancando el lunes
const ORDER = [1, 2, 3, 4, 5, 6, 0];

async function EquipoPageContent() {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business } = await requireBusiness();
  const tz = business.timezone;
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
