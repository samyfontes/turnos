import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { db } from "@/lib/db";
import { requireBusiness } from "@/lib/tenant";
import { DATE_RE, localDateOf } from "@/lib/time";
import { PageHeader } from "@/components/ui";
import { ManualBookingForm } from "./manual-form";

export const metadata = { title: "Nuevo turno" };

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 120) : "");

async function NuevoTurnoPageContent({ searchParams }: PageProps<"/panel/turnos/nuevo">) {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business, scope } = await requireBusiness();
  const sp = await searchParams;
  const [services, staff] = await Promise.all([
    db.service.findMany({ where: { businessId: business.id, active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, durationMinutes: true } }),
    db.staff.findMany({ where: { businessId: business.id, active: true, ...(scope.staffId ? { id: scope.staffId } : {}) }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  ]);
  const date = typeof sp.fecha === "string" && DATE_RE.test(sp.fecha) ? sp.fecha : localDateOf(new Date(), business.timezone);
  return (
    <div>
      <PageHeader title="Nuevo turno" subtitle="Para los que te piden por WhatsApp o en el local." />
      <ManualBookingForm
        services={services}
        staff={staff}
        defaultDate={date}
        customer={{ name: str(sp.nombre), phone: str(sp.telefono), email: str(sp.email) }}
      />
    </div>
  );
}

export default function NuevoTurnoPage(props: PageProps<"/panel/turnos/nuevo">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NuevoTurnoPageContent {...props} />
    </Suspense>
  );
}
