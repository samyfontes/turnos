import Link from "next/link";
import type { ReactNode } from "react";
import { BRAND_NAME, CONTACT_EMAIL, LEGAL_UPDATED_AT } from "@/lib/brand";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-10">
      <Link href="/" className="text-sm font-bold">{BRAND_NAME}</Link>
      <h1 className="mt-4 text-3xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-neutral-500">Última actualización: {LEGAL_UPDATED_AT}</p>
      <div className="legal mt-6 space-y-4 text-[15px] leading-relaxed text-neutral-800">{children}</div>
      <p className="mt-10 border-t border-neutral-200 pt-4 text-sm text-neutral-500">
        Consultas: {CONTACT_EMAIL ? <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : "por el canal de contacto de la app"}
        {" · "}
        <Link className="underline" href="/terminos">Términos</Link>
        {" · "}
        <Link className="underline" href="/privacidad">Privacidad</Link>
      </p>
    </main>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="pt-4 text-lg font-semibold text-neutral-900">{children}</h2>;
}

/** Links legales chicos para pies de página. */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <span className={className}>
      <Link href="/terminos" className="underline">Términos</Link>
      {" · "}
      <Link href="/privacidad" className="underline">Privacidad</Link>
    </span>
  );
}
