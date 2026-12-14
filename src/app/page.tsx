import Link from "next/link";
import { LinkButton } from "@/components/ui";
import { BRAND_NAME } from "@/lib/brand";
import { LegalLinks } from "@/components/legal";

const features = [
  { t: "Tus clientes reservan solos", d: "Un link para tu Instagram y tu WhatsApp. Eligen servicio, profesional y horario, a cualquier hora." },
  { t: "Recordatorio automático", d: "Les llega un aviso antes del turno para confirmar o cancelar. Si cancelan, el horario se libera solo." },
  { t: "Tu agenda en el celular", d: "Ves el día de un vistazo, cargás los turnos que te piden por WhatsApp en segundos." },
  { t: "Sin dobles turnos", d: "Dos clientes no pueden quedarse con el mismo horario, aunque reserven al mismo tiempo." },
];

export default function Home() {
  return (
    <main className="flex-1">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
        <span className="font-bold">{BRAND_NAME}</span>
        <Link href="/login" className="text-sm font-medium underline">Entrar</Link>
      </header>

      <section className="mx-auto max-w-4xl px-5 pb-12 pt-10">
        <p className="mb-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
          Para barberías y estéticas de Mendoza
        </p>
        <h1 className="max-w-2xl text-4xl font-bold leading-tight sm:text-5xl">
          Menos faltas. Menos WhatsApp. Más sillones ocupados.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-neutral-600">
          Tus clientes sacan turno solos desde un link, les llega el recordatorio, y vos te dedicás a cortar.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <LinkButton href="/login">Probar 14 días gratis</LinkButton>
          <span className="self-center text-sm text-neutral-500">Sin tarjeta. Lo armás en 5 minutos.</span>
        </div>
      </section>

      <section className="mx-auto grid max-w-4xl gap-3 px-5 pb-12 sm:grid-cols-2">
        {features.map((f) => (
          <div key={f.t} className="rounded-xl border border-neutral-200 bg-white p-5">
            <h2 className="font-semibold">{f.t}</h2>
            <p className="mt-1 text-sm text-neutral-600">{f.d}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-4xl px-5 pb-16">
        <div className="rounded-2xl bg-neutral-900 p-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-400">Opcional</p>
          <h2 className="mt-1 text-xl font-bold">Cobrá seña con Mercado Pago</h2>
          <p className="mt-1 text-neutral-300">
            Conectás tu cuenta en un clic y el cliente paga la seña al reservar: la plata va directo a tu Mercado Pago. El que falta,
            pierde la seña, no vos. Si cancelás vos, se le devuelve sola.
          </p>
        </div>
      </section>

      <footer className="border-t border-neutral-200 py-6 text-center text-xs text-neutral-400">
        {BRAND_NAME} · Hecho en Mendoza · <LegalLinks />
      </footer>
    </main>
  );
}
