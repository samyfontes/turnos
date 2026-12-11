import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Card, PageHeader, PageSkeleton, ars } from "@/components/ui";
import { db } from "@/lib/db";
import { searchCustomers, statsFor } from "@/lib/customers";
import { requireBusiness } from "@/lib/tenant";
import { customerWhere } from "@/lib/team";
import { formatDateTime, requestTime } from "@/lib/time";

export const metadata = { title: "Clientes" };

async function ClientesPageContent({ searchParams }: PageProps<"/panel/clientes">) {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business, scope } = await requireBusiness();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const now = new Date(requestTime());
  const [customers, total] = await Promise.all([
    searchCustomers(business.id, q, 50, scope),
    db.customer.count({ where: { businessId: business.id, ...customerWhere(scope) } }),
  ]);
  const stats = await statsFor(business.id, customers.map((c) => c.id), now, scope);
  const tz = business.timezone;

  return (
    <div>
      <PageHeader title="Clientes" subtitle={scope.staffId ? `${total} que atendiste vos.` : `${total} en total. Se agregan solos cuando reservan.`} />
      <form className="mb-4 flex gap-2" role="search">
        <input className="field flex-1" name="q" defaultValue={q} placeholder="Buscar por nombre o teléfono" autoComplete="off" />
        <button className="rounded-lg border border-neutral-300 px-3 text-sm font-medium">Buscar</button>
      </form>
      {customers.length === 0 ? (
        <Card className="py-10 text-center text-neutral-500">{q ? "No encontramos a nadie con eso." : "Todavía no tenés clientes."}</Card>
      ) : (
        <ul className="space-y-2">
          {customers.map((c) => {
            const s = stats.get(c.id)!;
            return (
              <li key={c.id}>
                <Link href={`/panel/clientes/${c.id}`} className="block">
                  <Card className="flex items-center justify-between gap-3 hover:border-neutral-400">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{c.name}</p>
                      <p className="text-xs text-neutral-500">
                        {s.visits} {s.visits === 1 ? "visita" : "visitas"}
                        {s.spentArs > 0 && <> · {ars(s.spentArs)}</>}
                        {s.noShows > 0 && <span className="text-red-700"> · {s.noShows} {s.noShows === 1 ? "falta" : "faltas"}</span>}
                        {s.next && <> · próximo {formatDateTime(s.next, tz)}</>}
                      </p>
                    </div>
                    <span className="text-neutral-300">›</span>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {customers.length === 50 && <p className="mt-3 text-center text-xs text-neutral-400">Mostrando los 50 más recientes. Buscá para encontrar otros.</p>}
    </div>
  );
}

export default function ClientesPage(props: PageProps<"/panel/clientes">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ClientesPageContent {...props} />
    </Suspense>
  );
}
