import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { requireBusiness } from "@/lib/tenant";
import { PageHeader } from "@/components/ui";
import { SettingsForm } from "./settings-form";
import { LogoutButton } from "./logout-button";

export const metadata = { title: "Ajustes" };

async function AjustesPageContent() {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { business, user } = await requireBusiness();
  return (
    <div className="space-y-4">
      <PageHeader title="Ajustes" subtitle={user.email} />
      <SettingsForm business={business} appUrl={process.env.APP_URL ?? ""} />
      <LogoutButton />
    </div>
  );
}

export default function AjustesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AjustesPageContent />
    </Suspense>
  );
}
