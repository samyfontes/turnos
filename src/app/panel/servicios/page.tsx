import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { db } from "@/lib/db";
import { requireOwnerPage } from "@/lib/tenant";
import { Card, PageHeader, ars } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { createService, toggleService, updateService } from "./actions";

export const metadata = { title: "Servicios" };

type Staff = { id: string; name: string };

function ServiceFields({
  staff,
  defaults,
  mpConnected,
}: {
  staff: Staff[];
  defaults?: { name: string; durationMinutes: number; priceArs: number; depositArs: number; description: string | null; staffIds: string[] };
  mpConnected: boolean;
}) {
  return (
    <div className="space-y-3">
      <label className="block">
        <span className="label">Nombre</span>
        <input className="field" name="name" required defaultValue={defaults?.name} placeholder="Corte + barba" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">Duración (min)</span>
          <input className="field" name="durationMinutes" type="number" min={5} step={5} required defaultValue={defaults?.durationMinutes ?? 30} />
        </label>
        <label className="block">
          <span className="label">Precio ($)</span>
          <input className="field" name="priceArs" inputMode="numeric" required defaultValue={defaults?.priceArs} placeholder="10000" />
        </label>
      </div>
      <label className="block">
        <span className="label">Seña ($)</span>
        <input className="field" name="depositArs" inputMode="numeric" defaultValue={defaults?.depositArs || ""} placeholder="0 = sin seña" />
        <span className="mt-1 block text-xs text-neutral-500">
          {mpConnected ? "Se cobra con Mercado Pago al reservar online. Vacío o 0 = sin seña." : <>Para cobrar seña, conectá Mercado Pago en <Link className="underline" href="/panel/ajustes">Ajustes</Link>.</>}
        </span>
      </label>
      {staff.length > 1 && (
        <fieldset>
          <legend className="label">¿Quién lo hace?</legend>
          <div className="flex flex-wrap gap-2">
            {staff.map((s) => (
              <label key={s.id} className="flex items-center gap-1.5 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm">
                <input type="checkbox" name="staffIds" value={s.id} defaultChecked={defaults ? defaults.staffIds.includes(s.id) : true} />
                {s.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {staff.length === 1 && <input type="hidden" name="staffIds" value={staff[0].id} />}
    </div>
  );
}

async function ServiciosPageContent() {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business } = await requireOwnerPage();
  const [services, staff, mpConnected] = await Promise.all([
    db.service.findMany({
      where: { businessId: business.id },
      orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      include: { staff: { select: { staffId: true } } },
    }),
    db.staff.findMany({ where: { businessId: business.id, active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.mercadoPagoAccount.count({ where: { businessId: business.id } }).then((n) => n > 0),
  ]);

  return (
    <div className="space-y-4">
      <PageHeader title="Servicios" subtitle="Lo que tus clientes pueden reservar." />
      <ul className="space-y-2">
        {services.map((s) => (
          <li key={s.id}>
            <Card className={s.active ? "" : "opacity-60"}>
              <details>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{s.name} {!s.active && <span className="text-xs font-normal">(oculto)</span>}</p>
                    <p className="text-sm text-neutral-500">
                      {s.durationMinutes} min · {ars(s.priceArs)}
                      {s.depositArs > 0 && <> · seña {ars(s.depositArs)}{!mpConnected && " (sin MP conectado)"}</>}
                    </p>
                  </div>
                  <span className="text-sm text-neutral-400">Editar</span>
                </summary>
                <form action={updateService} className="mt-4 space-y-3">
                  <input type="hidden" name="id" value={s.id} />
                  <ServiceFields staff={staff} mpConnected={mpConnected} defaults={{ ...s, staffIds: s.staff.map((x) => x.staffId) }} />
                  <SubmitButton>Guardar</SubmitButton>
                </form>
                <form action={toggleService} className="mt-2">
                  <input type="hidden" name="id" value={s.id} />
                  <button className="text-sm text-neutral-500 underline">{s.active ? "Ocultar de la página" : "Volver a mostrar"}</button>
                </form>
              </details>
            </Card>
          </li>
        ))}
      </ul>
      <Card>
        <h2 className="mb-3 font-semibold">Agregar servicio</h2>
        <form action={createService} className="space-y-3">
          <ServiceFields staff={staff} mpConnected={mpConnected} />
          <SubmitButton>Agregar</SubmitButton>
        </form>
      </Card>
    </div>
  );
}

export default function ServiciosPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ServiciosPageContent />
    </Suspense>
  );
}
