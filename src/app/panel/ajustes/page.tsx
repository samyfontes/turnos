import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { requireBusiness } from "@/lib/tenant";
import { Card, PageHeader } from "@/components/ui";
import { SettingsForm } from "./settings-form";
import { LogoutButton } from "./logout-button";
import { PlanCard } from "./plan-card";
import { EmailPrefsForm } from "./email-prefs-form";
import { MercadoPagoCard } from "./mercadopago-card";
import { LogoForm } from "./logo-form";
import { logoUrl } from "@/lib/social";
import { db } from "@/lib/db";
import { isDemoSite } from "@/lib/demo";

export const metadata = { title: "Ajustes" };

async function AjustesPageContent({ searchParams }: PageProps<"/panel/ajustes">) {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business, user, role, ownStaff } = await requireBusiness();
  if (role !== "OWNER")
    return (
      <div className="space-y-4">
        <PageHeader title="Mi cuenta" subtitle={user.email} />
        <Card className="text-sm text-neutral-600">
          Entrás como <strong>{ownStaff?.name ?? "parte del equipo"}</strong> de <strong>{business.name}</strong>. Los datos del local, servicios y
          precios los maneja el dueño.
        </Card>
        <LogoutButton />
      </div>
    );
  const sp = await searchParams;
  const [mpAccount, servicesWithDeposit, optedOut] = await Promise.all([
    db.mercadoPagoAccount.findUnique({ where: { businessId: business.id }, select: { nickname: true, mpUserId: true, liveMode: true } }),
    db.service.count({ where: { businessId: business.id, active: true, depositArs: { gt: 0 } } }),
    db.customer.count({ where: { businessId: business.id, emailOptOutAt: { not: null } } }),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader title="Ajustes" subtitle={user.email} />
      <LogoForm src={logoUrl(business.slug, business.logoUpdatedAt)} businessName={business.name} />
      <MercadoPagoCard
        account={mpAccount}
        servicesWithDeposit={servicesWithDeposit}
        result={typeof sp.mp === "string" ? sp.mp : undefined}
        canUseTestAccount={(process.env.NODE_ENV !== "production" || isDemoSite()) && Boolean(process.env.MP_TEST_ACCESS_TOKEN)}
      />
      <SettingsForm business={business} appUrl={process.env.APP_URL ?? ""} />
      {role === "OWNER" && (
        <EmailPrefsForm
          prefs={{ emailReminders: business.emailReminders, emailConfirmations: business.emailConfirmations, ownerEmailAlerts: business.ownerEmailAlerts }}
          optedOut={optedOut}
        />
      )}
      {role === "OWNER" && <PlanCard businessId={business.id} now={new Date()} />}
      <LogoutButton />
    </div>
  );
}

export default function AjustesPage(props: PageProps<"/panel/ajustes">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AjustesPageContent {...props} />
    </Suspense>
  );
}
