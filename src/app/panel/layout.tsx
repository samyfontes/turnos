import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { requireBusiness } from "@/lib/tenant";
import { requestTime } from "@/lib/time";
import { PanelNav, PanelNavView } from "./panel-nav";
import { billingState } from "@/lib/billing";
import { BillingBanner } from "./billing-banner";

/** Parte del header que depende de la sesión: va detrás de Suspense para no bloquear el layout. */
async function BusinessBar() {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business, isAdmin, isOwner } = await requireBusiness();
  const sub = business.subscription;
  const now = requestTime();
  const billing = billingState(sub, new Date(now));
  const trialDays = isOwner && sub && billing === "TRIAL" ? Math.ceil((sub.trialEndsAt.getTime() - now) / 86_400_000) : null;
  return (
    <>
      <Link href="/panel" className="truncate font-bold">{business.name}</Link>
      <div className="flex items-center gap-2 text-xs">
        {trialDays !== null && (
          <span className="rounded-full bg-amber-100 px-2 py-1 font-medium text-amber-800">
            Prueba: {trialDays} {trialDays === 1 ? "día" : "días"}
          </span>
        )}
        {isOwner && (billing === "TRIAL_EXPIRED" || billing === "PAST_DUE") && (
          <span className="rounded-full bg-red-100 px-2 py-1 font-medium text-red-700">
            {billing === "TRIAL_EXPIRED" ? "Prueba vencida" : "Pago vencido"}
          </span>
        )}
        {isAdmin && (
          <Link href="/admin" className="rounded-full bg-neutral-900 px-2 py-1 font-medium text-white">
            Admin
          </Link>
        )}
        <a href={`/${business.slug}`} target="_blank" className="rounded-full border border-neutral-300 px-2 py-1 font-medium">
          Ver mi página ↗
        </a>
      </div>
    </>
  );
}

/** El menú depende del rol (dueño o barbero). */
async function RoleNav({ variant }: { variant: "top" | "bottom" }) {
  await io();
  const { role } = await requireBusiness();
  return (
    <Suspense fallback={<PanelNavView variant={variant} path={null} role={role} />}>
      <PanelNav variant={variant} role={role} />
    </Suspense>
  );
}

export default function PanelLayout({ children }: LayoutProps<"/panel">) {
  return (
    <div className="flex min-h-full flex-1 flex-col pb-20 md:pb-0">
      <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <Suspense fallback={<span className="h-5 w-32 animate-pulse rounded bg-neutral-200" />}>
            <BusinessBar />
          </Suspense>
        </div>
        <Suspense fallback={<PanelNavView variant="top" path={null} role={null} />}>
          <RoleNav variant="top" />
        </Suspense>
      </header>
      <Suspense fallback={null}>
        <BillingBanner />
      </Suspense>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5">{children}</main>
      <Suspense fallback={<PanelNavView variant="bottom" path={null} role={null} />}>
        <RoleNav variant="bottom" />
      </Suspense>
    </div>
  );
}
