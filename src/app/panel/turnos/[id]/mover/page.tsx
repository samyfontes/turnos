import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, PageSkeleton } from "@/components/ui";
import { db } from "@/lib/db";
import { getDayAvailability } from "@/lib/bookings";
import { requireBusiness } from "@/lib/tenant";
import { bookingWhere } from "@/lib/team";
import { DATE_RE, formatDateTime, formatTime, localDateOf } from "@/lib/time";
import { MoveForm } from "./move-form";

export const metadata = { title: "Mover turno" };

async function MoverPageContent({ params, searchParams }: PageProps<"/panel/turnos/[id]/mover">) {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business, scope } = await requireBusiness();
  const { id } = await params;
  const sp = await searchParams;
  const b = await db.booking.findFirst({
    where: { id, businessId: business.id, ...bookingWhere(scope) },
    include: { customer: true, service: true, staff: true },
  });
  if (!b) notFound();
  const tz = business.timezone;
  if (b.status !== "CONFIRMED")
    return <PageHeader title="Mover turno" subtitle="Este turno ya no está confirmado, no se puede mover." />;

  const date = typeof sp.fecha === "string" && DATE_RE.test(sp.fecha) ? sp.fecha : localDateOf(b.startsAt, tz);
  const [staff, availability] = await Promise.all([
    db.staff.findMany({ where: { businessId: business.id, active: true, ...(scope.staffId ? { id: scope.staffId } : {}) }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    getDayAvailability({ businessId: business.id, serviceId: b.serviceId, date, excludeBookingId: b.id }),
  ]);

  return (
    <div>
      <PageHeader
        title="Mover turno"
        subtitle={
          <>
            {b.customer.name} · {b.service.name} · ahora: <span className="font-medium">{formatDateTime(b.startsAt, tz)}</span>
            {staff.length > 1 && <> con {b.staff.name}</>}
          </>
        }
      />
      <MoveForm
        bookingId={b.id}
        date={date}
        staff={staff}
        currentStaffId={b.staffId}
        availability={availability.map((a) => ({ ...a, slots: a.slots.map((s) => formatTime(s, tz)) }))}
        hasEmail={Boolean(b.customer.email)}
      />
    </div>
  );
}

export default function MoverPage(props: PageProps<"/panel/turnos/[id]/mover">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MoverPageContent {...props} />
    </Suspense>
  );
}
