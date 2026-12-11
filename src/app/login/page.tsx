import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { BRAND_NAME } from "@/lib/brand";
import { LegalLinks } from "@/components/legal";

export const metadata = { title: "Entrar" };

async function LoginPageContent() {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  if (await getSession()) redirect("/panel");
  const google = Boolean(process.env.GOOGLE_CLIENT_ID);
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-12">
      <p className="text-sm font-bold tracking-tight">{BRAND_NAME}</p>
      <h1 className="mt-2 text-2xl font-bold">Entrá a tu agenda</h1>
      <p className="mt-1 text-sm text-neutral-500">Te mandamos un link al email. Sin contraseñas.</p>
      <div className="mt-6">
        <LoginForm google={google} />
      </div>
      <p className="mt-6 text-xs text-neutral-400">
        Al entrar aceptás los términos y la política de privacidad: <LegalLinks />.
      </p>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LoginPageContent />
    </Suspense>
  );
}
