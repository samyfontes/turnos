import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card, LinkButton, PageHeader, PageSkeleton, ars } from "@/components/ui";
import { db } from "@/lib/db";
import { statsFor } from "@/lib/customers";
import { whatsappLink } from "@/lib/phone";
import { requireBusiness } from "@/lib/tenant";
import { bookingWhere, customerWhere } from "@/lib/team";
import { formatDateTime, localDateOf, requestTime } from "@/lib/time";
import { CustomerForm } from "./customer-form";

export const metadata = { title: "Cliente" };

const statusText: Record<string, { text: string; cls: string }> = {
  CONFIRMED: { text: "Confirmado", cls: "text-emerald-700" },
  HOLD: { text: "Esperando seña", cls: "text-amber-700" },
  COMPLETED: { text: "Vino", cls: "text-neutral-600" },
  NO_SHOW: { text: "No vino", cls: "text-red-700" },
  CANCELLED: { text: "Cancelado", cls: "text-neutral-400 line-through" },
};

async function ClientePageContent({ params }: PageProps<"/panel/clientes/[id]">) {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business, scope } = await requireBusiness();
  const { id } = await params;
  const c = await db.customer.findFirst({ where: { id, businessId: business.id, ...customerWhere(scope) } });
  if (!c) notFound();
  const now = new Date(requestTime());
  const [stats, bookings] = await Promise.all([
    statsFor(business.id, [c.id], now, scope).then((m) => m.get(c.id)!),
    db.booking.findMany({
      where: { businessId: business.id, ...bookingWhere(scope), customerId: c.id },
      orderBy: { startsAt: "desc" },
      take: 100,
      include: { service: { select: { name: true } }, staff: { select: { name: true } } },
    }),
  ]);
  const tz = business.timezone;
  const attended = stats.visits + stats.noShows;
  const params2 = new URLSearchParams({ nombre: c.name, telefono: c.phone, ...(c.email ? { email: c.email } : {}) });

  return (
    <div className="space-y-4">
      <PageHeader
        title={c.name}
        subtitle={
          <>
            {c.phone}
            {c.email && <> · {c.email}</>} · cliente desde {localDateOf(c.createdAt, tz).split("-").reverse().join("/")}
          </>
        }
        action={<Link href="/panel/clientes" className="text-sm text-neutral-500 underline">Clientes</Link>}
      />

      {c.emailOptOutAt && (
        <p className="rounded-lg bg-neutral-100 px-3 py-2 text-sm text-neutral-600">
          🔕 Pidió no recibir recordatorios por email (desde el {localDateOf(c.emailOptOutAt, tz).split("-").reverse().join("/")}). Recordale por
          WhatsApp desde la agenda.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <LinkButton href={`/panel/turnos/nuevo?${params2}`}>Nuevo turno</LinkButton>
        <a href={whatsappLink(c.phone, `Hola ${c.name}! Te escribo de ${business.name}.`)} target="_blank" className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium">
          WhatsApp
        </a>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Card>
          <p className="text-2xl font-bold">{stats.visits}</p>
          <p className="text-xs text-neutral-500">visitas</p>
        </Card>
        <Card>
          <p className="text-2xl font-bold">{ars(stats.spentArs)}</p>
          <p className="text-xs text-neutral-500">gastado</p>
        </Card>
        <Card>
          <p className={`text-2xl font-bold ${stats.noShows > 0 ? "text-red-700" : ""}`}>{stats.noShows}</p>
          <p className="text-xs text-neutral-500">{attended > 0 ? `faltas (${Math.round((stats.noShows / attended) * 100)}%)` : "faltas"}</p>
        </Card>
      </div>

      <Card>
        <CustomerForm c={c} />
      </Card>

      <div>
        <h2 className="mb-2 font-semibold">Turnos</h2>
        {bookings.length === 0 ? (
          <p className="text-sm text-neutral-500">Sin turnos.</p>
        ) : (
          <Card className="divide-y divide-neutral-100 p-0">
            {bookings.map((b) => {
              const st = statusText[b.status];
              return (
                <Link key={b.id} href={`/panel?fecha=${localDateOf(b.startsAt, tz)}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-neutral-50">
                  <span className="min-w-0">
                    <span className="block font-medium">{formatDateTime(b.startsAt, tz)}</span>
                    <span className="block truncate text-xs text-neutral-500">
                      {b.service.name} · {b.staff.name} · {ars(b.priceArs)}
                    </span>
                  </span>
                  <span className={`shrink-0 text-xs font-medium ${st.cls}`}>{st.text}</span>
                </Link>
              );
            })}
          </Card>
        )}
      </div>
    </div>
  );
}

export default function ClientePage(props: PageProps<"/panel/clientes/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ClientePageContent {...props} />
    </Suspense>
  );
}
