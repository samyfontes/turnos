import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cacheLife, cacheTag, io } from "next/cache";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getDayAvailability } from "@/lib/bookings";
import { addDays, DATE_RE, formatDateTime, formatTime, localDateOf, localToUtc, weekdayOf } from "@/lib/time";
import { whatsappLink } from "@/lib/phone";
import { instagramUrl, logoUrl, mapsUrl } from "@/lib/social";
import { Card, ars } from "@/components/ui";
import { BookingForm } from "./booking-form";
import { BRAND_NAME } from "@/lib/brand";
import { LegalLinks } from "@/components/legal";
import { publicBooking } from "@/lib/billing";

type Props = PageProps<"/[slug]">;

async function load(slug: string) {
  return db.business.findUnique({
    where: { slug },
    include: {
      mpAccount: { select: { id: true } },
      subscription: { select: { status: true, trialEndsAt: true, currentPeriodEnd: true, pausedAt: true } },
      services: { where: { active: true, staff: { some: { staff: { active: true } } } }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      staff: {
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: { services: { select: { serviceId: true } }, workingHours: { select: { weekday: true } } },
      },
    },
  });
}

async function publicInfo(slug: string) {
  "use cache";
  cacheTag(`business:${slug}`);
  cacheLife("hours");
  return db.business.findUnique({ where: { slug }, select: { name: true, description: true, address: true, logoUpdatedAt: true } });
}

/** Lo que se ve al compartir el link por WhatsApp / Instagram. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const b = await publicInfo(slug);
  if (!b) return {};
  const title = `Sacá turno en ${b.name}`;
  const description = b.description ?? `Reservá tu turno online en ${b.name}${b.address ? ` · ${b.address}` : ""}.`;
  const logo = logoUrl(slug, b.logoUpdatedAt);
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, type: "website", locale: "es_AR", ...(logo ? { images: [{ url: logo, width: 256, height: 256 }] } : {}) },
    twitter: { card: "summary", title, description },
  };
}

const q = (base: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(base)) if (v) p.set(k, v);
  return `?${p.toString()}`;
};

const DAYS_SHOWN = 14;

async function PublicBookingPageContent({ params, searchParams }: Props) {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { slug } = await params;
  const business = await load(slug);
  if (!business) notFound();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const tz = business.timezone;
  // Prueba o pago vencido hace más de 7 días (o baja): la página se pausa, sin perder la info de contacto
  const booking = publicBooking(business.subscription, new Date());
  // La seña solo se pide si el negocio conectó Mercado Pago (igual que en createBooking)
  const depositOf = (s: { depositArs: number }) => (business.mpAccount ? s.depositArs : 0);

  const service = business.services.find((s) => s.id === str("s"));
  const staffForService = service ? business.staff.filter((st) => st.services.some((x) => x.serviceId === service.id)) : [];
  const singleStaff = staffForService.length === 1 ? staffForService[0] : null;
  const staffParam = singleStaff ? singleStaff.id : str("p");
  const chosenStaff = staffParam && staffParam !== "any" ? staffForService.find((s) => s.id === staffParam) : undefined;
  const staffChosen = Boolean(singleStaff || staffParam === "any" || chosenStaff);

  const today = localDateOf(new Date(), tz);
  const lastDay = addDays(today, Math.min(business.maxDaysAhead, DAYS_SHOWN - 1));
  const dParam = str("d");
  const date = dParam && DATE_RE.test(dParam) && dParam >= today && dParam <= lastDay ? dParam : undefined;
  const hourParam = str("h");

  // Días en que alguien relevante trabaja
  const relevant = chosenStaff ? [chosenStaff] : staffForService;
  const workDays = new Set(relevant.flatMap((s) => s.workingHours.map((w) => w.weekday)));
  const days = Array.from({ length: Math.min(business.maxDaysAhead, DAYS_SHOWN - 1) + 1 }, (_, i) => addDays(today, i));
  // Días con el local cerrado entero (feriados, vacaciones)
  const closures = await db.businessClosure.findMany({
    where: { businessId: business.id, startsAt: { lt: localToUtc(addDays(lastDay, 1), 0, tz) }, endsAt: { gt: localToUtc(today, 0, tz) } },
    select: { startsAt: true, endsAt: true },
  });
  const closedDays = new Set(
    days.filter((d) => {
      const from = localToUtc(d, 0, tz);
      const to = localToUtc(addDays(d, 1), 0, tz);
      return closures.some((c) => c.startsAt <= from && c.endsAt >= to);
    }),
  );

  // Slots del día elegido (unión si es "cualquiera")
  let slots: Date[] = [];
  if (service && staffChosen && date) {
    const avail = await getDayAvailability({
      businessId: business.id,
      serviceId: service.id,
      date,
      staffId: chosenStaff?.id ?? null,
    });
    const set = new Map<number, Date>();
    for (const a of avail) for (const s of a.slots) set.set(s.getTime(), s);
    slots = [...set.values()].sort((a, b) => a.getTime() - b.getTime());
  }
  const chosenSlot = hourParam ? slots.find((s) => s.toISOString() === hourParam) : undefined;

  const base = { s: service?.id, p: singleStaff ? undefined : staffParam, d: date };
  const logo = logoUrl(business.slug, business.logoUpdatedAt);

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
      <header className="mb-6 flex items-start gap-4">
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element -- imagen propia de 256 px, ya optimizada
          <img src={logo} alt={`Logo de ${business.name}`} width={64} height={64} className="h-16 w-16 shrink-0 rounded-full border border-neutral-200 object-cover" />
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">{business.name}</h1>
          {business.description && <p className="mt-1 text-sm text-neutral-600">{business.description}</p>}
          <div className="mt-2 flex flex-wrap gap-2 text-sm">
            {business.address && (
              <a className="rounded-full border border-neutral-300 bg-white px-3 py-1" href={mapsUrl(business.address)} target="_blank" rel="noreferrer">
                📍 {business.address}
              </a>
            )}
            {business.phone && (
              <a className="rounded-full border border-neutral-300 bg-white px-3 py-1" href={whatsappLink(business.phone)} target="_blank" rel="noreferrer">
                💬 WhatsApp
              </a>
            )}
            {business.instagram && (
              <a className="rounded-full border border-neutral-300 bg-white px-3 py-1" href={instagramUrl(business.instagram)} target="_blank" rel="noreferrer">
                📷 @{business.instagram}
              </a>
            )}
          </div>
        </div>
      </header>

      {booking.open ? (
      <>
      {/* Paso 1: servicio */}
      <section className="mb-4">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">1. Servicio</h2>
        {service ? (
          <Card className="flex items-center justify-between">
            <div>
              <p className="font-semibold">{service.name}</p>
              <p className="text-sm text-neutral-500">
                {service.durationMinutes} min · {ars(service.priceArs)}
                {depositOf(service) > 0 && <> · seña {ars(depositOf(service))}</>}
              </p>
            </div>
            <Link href={`/${slug}`} className="text-sm underline">Cambiar</Link>
          </Card>
        ) : business.services.length === 0 ? (
          <Card>Este negocio todavía no cargó servicios.</Card>
        ) : (
          <ul className="space-y-2">
            {business.services.map((s) => (
              <li key={s.id}>
                <Link href={q({ s: s.id })} className="block rounded-xl border border-neutral-200 bg-white p-4 hover:border-neutral-900">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold">{s.name}</p>
                      {s.description && <p className="text-sm text-neutral-500">{s.description}</p>}
                      <p className="text-sm text-neutral-500">{s.durationMinutes} min</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{ars(s.priceArs)}</p>
                      {depositOf(s) > 0 && <p className="text-xs text-neutral-500">seña {ars(depositOf(s))}</p>}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Paso 2: profesional */}
      {service && !singleStaff && (
        <section className="mb-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">2. ¿Con quién?</h2>
          <div className="flex flex-wrap gap-2">
            {[{ id: "any", name: "Cualquiera" }, ...staffForService].map((st) => {
              const active = staffParam === st.id;
              return (
                <Link
                  key={st.id}
                  href={q({ s: service.id, p: st.id, d: date })}
                  className={`rounded-full border px-4 py-2 text-sm font-medium ${active ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"}`}
                >
                  {st.name}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Paso 3: día y hora */}
      {service && staffChosen && (
        <section className="mb-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">{singleStaff ? "2" : "3"}. Día y hora</h2>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
            {days.map((d) => {
              const closed = closedDays.has(d);
              const works = workDays.has(weekdayOf(d)) && !closed;
              const [, m, dd] = d.split("-");
              const label = d === today ? "Hoy" : d === addDays(today, 1) ? "Mañ." : ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][weekdayOf(d)];
              const cls = `flex w-14 shrink-0 flex-col items-center rounded-xl border py-2 text-sm ${
                d === date ? "border-neutral-900 bg-neutral-900 text-white" : works ? "border-neutral-300 bg-white" : "border-neutral-100 text-neutral-300"
              }`;
              return works ? (
                <Link key={d} href={q({ ...base, d })} className={cls} scroll={false}>
                  <span className="text-xs">{label}</span>
                  <span className="font-semibold">{dd}/{m}</span>
                </Link>
              ) : (
                <span key={d} className={cls} title={closed ? "Cerrado" : undefined}>
                  <span className="text-xs">{closed ? "Cerr." : label}</span>
                  <span className={`font-semibold ${closed ? "line-through" : ""}`}>{dd}/{m}</span>
                </span>
              );
            })}
          </div>
          {date && (
            <div className="mt-3">
              {slots.length === 0 ? (
                <p className="text-sm text-neutral-500">No quedan horarios este día. Probá otro.</p>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {slots.map((s) => {
                    const iso = s.toISOString();
                    return (
                      <Link
                        key={iso}
                        href={q({ ...base, h: iso })}
                        scroll={false}
                        className={`rounded-lg border py-2 text-center text-sm font-medium tabular-nums ${iso === hourParam ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white"}`}
                      >
                        {formatTime(s, tz)}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Paso 4: datos */}
      {service && chosenSlot && (
        <section className="mb-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-400">Tus datos</h2>
          <Card>
            <p className="mb-3 text-sm">
              <strong>{service.name}</strong> · <span className="capitalize">{formatDateTime(chosenSlot, tz)}</span>
              {chosenStaff && <> · con {chosenStaff.name}</>}
              {singleStaff && staffForService.length === 1 && business.staff.length > 1 && <> · con {singleStaff.name}</>}
            </p>
            <BookingForm
              slug={slug}
              serviceId={service.id}
              staffId={chosenStaff?.id ?? singleStaff?.id ?? "any"}
              startsAt={chosenSlot.toISOString()}
              backHref={q(base)}
              depositArs={depositOf(service)}
            />
          </Card>
        </section>
      )}
      {hourParam && !chosenSlot && service && date && (
        <p className="text-sm text-red-700">Ese horario ya no está disponible. Elegí otro.</p>
      )}

      </>
      ) : (
        <Card className="text-center">
          <p className="font-semibold">Por ahora no se pueden sacar turnos online.</p>
          <p className="mt-1 text-sm text-neutral-600">
            {business.phone ? "Escribile al negocio por WhatsApp para coordinar tu turno." : "Comunicate con el negocio para coordinar tu turno."}
          </p>
          {business.phone && (
            <a href={whatsappLink(business.phone)} target="_blank" rel="noreferrer" className="mt-3 inline-block rounded-xl bg-emerald-600 px-4 py-2 font-medium text-white">
              Escribir por WhatsApp
            </a>
          )}
        </Card>
      )}

      <footer className="mt-10 text-center text-xs text-neutral-400">
        Turnos con <Link href="/" className="underline">{BRAND_NAME}</Link> · <LegalLinks />
      </footer>
    </main>
  );
}

export default function PublicBookingPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PublicBookingPageContent {...props} />
    </Suspense>
  );
}
