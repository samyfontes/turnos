import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { acceptPendingInvite } from "@/lib/team";
import { OnboardingForm } from "./onboarding-form";
import { BRAND_NAME } from "@/lib/brand";

export const metadata = { title: "Creá tu barbería" };

async function OnboardingPageContent() {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const user = await requireUser();
  if (await db.membership.findFirst({ where: { userId: user.id } })) redirect("/panel");
  // Barbero invitado: se suma al equipo en vez de crear una barbería
  if (await acceptPendingInvite(user)) redirect("/panel");
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
      <p className="text-sm font-bold">{BRAND_NAME}</p>
      <h1 className="mt-2 text-2xl font-bold">Armemos tu agenda</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Un minuto. Después ajustás servicios y horarios. 14 días de prueba, sin tarjeta.
      </p>
      <div className="mt-6">
        <OnboardingForm defaultOwnerName={user.name && !user.name.includes("@") ? user.name : ""} />
      </div>
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OnboardingPageContent />
    </Suspense>
  );
}
