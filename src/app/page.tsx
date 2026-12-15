import Image from "next/image";
import Link from "next/link";
import { Archivo } from "next/font/google";
import type { ReactNode } from "react";
import { BRAND_NAME, DEMO_BOOKING_URL } from "@/lib/brand";
import { LegalLinks } from "@/components/legal";
import { LossCalculator } from "./loss-calculator";

const display = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" });

const RED = "#d6232f";

/** Captura real de la app dentro de un marco de celular. */
function Phone({ src, alt, className = "", preload = false }: { src: string; alt: string; className?: string; preload?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-[1.75rem] border-[5px] border-neutral-900 bg-white shadow-[0_24px_48px_-16px_rgba(0,0,0,0.35)] ${className}`}>
      <Image src={src} alt={alt} width={780} height={1328} preload={preload} sizes="(min-width: 768px) 280px, 60vw" className="h-auto w-full" />
    </div>
  );
}

function Btn({ href, children, tone = "dark", external = false }: { href: string; children: ReactNode; tone?: "dark" | "light" | "outline"; external?: boolean }) {
  const tones = {
    dark: "bg-neutral-900 text-white hover:bg-neutral-700",
    light: "bg-white text-neutral-900 hover:bg-neutral-100",
    outline: "border border-current hover:bg-white/10",
  };
  const cls = `inline-flex min-h-11 items-center justify-center rounded-md px-5 text-[15px] font-semibold transition ${tones[tone]}`;
  return external ? (
    <a href={href} target="_blank" rel="noopener" className={cls}>{children}</a>
  ) : (
    <Link href={href} className={cls}>{children}</Link>
  );
}

const H2 = ({ children }: { children: ReactNode }) => (
  <h2 className="font-display max-w-2xl text-[2rem] font-extrabold leading-[1.05] tracking-[-0.01em] [font-stretch:92%] [word-spacing:0.04em] sm:text-[2.6rem]">{children}</h2>
);

const panel = [
  { t: "El día de un vistazo", d: "Quién viene, a qué hora y con quién. Después marcás quién vino y quién faltó." },
  { t: "Los que piden por WhatsApp", d: "Los cargás vos en segundos, y si les ponés el email también les llega el recordatorio." },
  { t: "Mover o cancelar", d: "Cambiás el horario o cancelás y al cliente le llega el aviso. Si había seña, se le devuelve sola." },
  { t: "Una ficha por cliente", d: "Visitas, cuánto gastó, cuántas veces faltó y tus notas: “degradé bajo con 1”." },
];

const deposit = [
  { when: "El cliente viene", what: "Se descuenta del precio" },
  { when: "Cancela a tiempo, dentro de tu límite de horas", what: "Se le devuelve sola" },
  { when: "Cancelás vos el turno", what: "Se le devuelve sola" },
  { when: "No paga en 15 minutos", what: "El horario se libera" },
  { when: "No viene", what: "Te la quedás vos", strong: true },
];

const more = [
  { t: "Un horario por profesional", d: "Con turno partido, francos y vacaciones. Esos días nadie reserva con esa persona." },
  { t: "Tus clientes, a salvo", d: "Si querés, cada profesional ve solo sus turnos y sus clientes." },
  { t: "Feriados y cierres", d: "Cerrás el local un día o una tarde y la página deja de ofrecer esos horarios." },
  { t: "Recordatorio automático", d: "Por email antes del turno, con botones para confirmar o cancelar." },
  { t: "Recordar por WhatsApp", d: "Un botón abre tu WhatsApp con el mensaje ya escrito para ese cliente." },
  { t: "Sin turnos pisados", d: "Dos personas no pueden quedarse con el mismo horario, aunque reserven a la vez." },
];

const faqs = [
  { q: "¿Mis clientes tienen que descargar algo?", a: "No. Reservan desde tu link, en el navegador, con nombre y celular." },
  { q: "¿Y los que me siguen escribiendo?", a: "Los atendés igual: les pasás el link o cargás vos el turno desde el panel." },
  { q: "¿Tengo que cobrar seña?", a: "No. Es opcional y la ponés solo en los servicios que quieras." },
  { q: "¿La plata de la seña pasa por ustedes?", a: "No. Va directo a tu cuenta de Mercado Pago." },
  { q: "¿Funciona en el celular?", a: "Sí, y lo podés instalar como una app desde el navegador, sin pasar por ninguna tienda." },
  { q: "¿Qué pasa cuando termina la prueba?", a: "Te avisamos antes. No pedimos tarjeta, así que nada se cobra solo." },
];

export default function Home() {
  return (
    <main className={`${display.variable} flex-1 bg-white text-neutral-900`}>
      <header className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-5 sm:px-8">
        <span className="font-display text-xl font-extrabold tracking-[-0.01em] [font-stretch:92%] [word-spacing:0.04em]">{BRAND_NAME}</span>
        <nav className="flex items-center gap-6 text-[15px]">
          <a href="#reserva" className="hidden text-neutral-600 hover:text-neutral-900 sm:inline">Cómo funciona</a>
          <a href="#sena" className="hidden text-neutral-600 hover:text-neutral-900 sm:inline">Seña</a>
          <a href="#preguntas" className="hidden text-neutral-600 hover:text-neutral-900 sm:inline">Preguntas</a>
          <Link href="/login" className="font-semibold">Entrar</Link>
        </nav>
      </header>

      {/* Portada: texto a la izquierda, la app sobre un campo celeste que llega al borde */}
      <section className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col justify-center px-5 pb-10 pt-4 sm:px-8 md:py-20 md:pl-[max(2rem,calc((100vw-1240px)/2+2rem))]">
          <p className="text-[15px] text-neutral-600">Para barberías y estéticas de Mendoza</p>
          <h1 className="font-display mt-3 max-w-xl text-[2.25rem] font-extrabold leading-[1.02] tracking-[-0.01em] [font-stretch:92%] [word-spacing:0.04em] sm:text-[3.4rem]">
            La agenda de turnos que trabaja mientras vos atendés
          </h1>
          <p className="mt-5 max-w-md text-[17px] leading-relaxed text-neutral-700">
            Tus clientes reservan desde un link en tu Instagram, les llega un recordatorio antes del turno y, si querés, dejan una
            seña con Mercado Pago.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Btn href="/login">Probar 14 días gratis</Btn>
            <Btn href={DEMO_BOOKING_URL} tone="outline" external>Reservar en la demo</Btn>
          </div>
          <p className="mt-4 text-sm text-neutral-500">Sin tarjeta. Se configura en cinco minutos.</p>
        </div>
        <div className="relative flex items-end justify-center gap-4 overflow-hidden bg-[#e3ecf5] px-5 pt-10 md:pt-16">
          <Phone src="/landing/reserva-servicio.webp" alt="Página de reserva de una barbería" className="mb-[-4rem] w-[44%] max-w-[280px] translate-y-10" />
          <Phone src="/landing/panel-agenda.webp" alt="Agenda del día en el panel del negocio" className="mb-[-4rem] w-[44%] max-w-[280px]" preload />
        </div>
      </section>

      {/* Calculadora */}
      <section className="border-b border-neutral-200">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-5 py-16 sm:px-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:py-24">
          <div>
            <H2>¿Cuánto te cuestan los que no vienen?</H2>
            <p className="mt-4 max-w-md text-neutral-700">
              Un turno vacío no se recupera. Poné tus números: el recordatorio y la seña existen para achicar esta cifra.
            </p>
          </div>
          <LossCalculator />
        </div>
      </section>

      {/* Cómo reserva un cliente */}
      <section id="reserva" className="mx-auto max-w-[1240px] scroll-mt-4 px-5 py-16 sm:px-8 md:py-24">
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <H2>Un link en tu Instagram. Tus clientes reservan solos, a cualquier hora.</H2>
          <a href={DEMO_BOOKING_URL} target="_blank" rel="noopener" className="text-[15px] font-semibold underline decoration-2 underline-offset-4" style={{ textDecorationColor: RED }}>
            Probalo en la barbería de demo
          </a>
        </div>
        <div className="mt-12 grid gap-10 sm:grid-cols-3 sm:gap-6 lg:gap-12">
          {[
            { src: "/landing/reserva-servicio.webp", t: "Eligen el servicio", d: "Con precio y duración. Sin descargar nada ni crear una cuenta." },
            { src: "/landing/reserva-horario.webp", t: "Eligen con quién y cuándo", d: "Solo aparecen los horarios que de verdad están libres." },
            { src: "/landing/reserva-datos.webp", t: "Dejan nombre y celular", d: "Y si el servicio lleva seña, la pagan ahí con Mercado Pago." },
          ].map((s) => (
            <figure key={s.t}>
              <Phone src={s.src} alt={s.t} className="mx-auto w-[62%] sm:w-full" />
              <figcaption className="mt-5 border-t border-neutral-900 pt-3">
                <span className="block font-semibold">{s.t}</span>
                <span className="mt-1 block text-[15px] text-neutral-600">{s.d}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Panel del dueño */}
      <section className="bg-[#e3ecf5]">
        <div className="mx-auto grid max-w-[1240px] gap-12 px-5 py-16 sm:px-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-center md:py-24">
          <div className="flex justify-center gap-4">
            <Phone src="/landing/panel-nuevo.webp" alt="Cargar un turno a mano" className="w-[46%] max-w-[240px]" />
            <Phone src="/landing/panel-cliente.webp" alt="Ficha de un cliente" className="w-[46%] max-w-[240px] translate-y-8" />
          </div>
          <div>
            <H2>Tu agenda y tus clientes, en el bolsillo</H2>
            <dl className="mt-8 divide-y divide-neutral-900/15 border-y border-neutral-900/15">
              {panel.map((p) => (
                <div key={p.t} className="grid gap-1 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6">
                  <dt className="font-semibold">{p.t}</dt>
                  <dd className="text-[15px] text-neutral-700">{p.d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Seña */}
      <section id="sena" className="mx-auto grid max-w-[1240px] scroll-mt-4 gap-10 px-5 py-16 sm:px-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:py-24">
        <div>
          <H2>Seña con Mercado Pago, si la querés</H2>
          <p className="mt-4 max-w-md text-neutral-700">
            Conectás tu cuenta una vez y elegís qué servicios la llevan y de cuánto. La plata va directo a tu Mercado Pago, sin
            intermediarios.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b-2 border-neutral-900">
                <th className="py-3 pr-4 font-semibold">Si…</th>
                <th className="py-3 font-semibold">la seña…</th>
              </tr>
            </thead>
            <tbody>
              {deposit.map((r) => (
                <tr key={r.when} className="border-b border-neutral-200">
                  <td className="py-4 pr-4 text-neutral-700">{r.when}</td>
                  <td className="py-4 font-semibold" style={r.strong ? { color: RED } : undefined}>{r.what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Equipo y el resto */}
      <section className="border-t border-neutral-200">
        <div className="mx-auto max-w-[1240px] px-5 py-16 sm:px-8 md:py-24">
          <H2>Pensado para un local con varios profesionales</H2>
          <div className="mt-10 grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((m) => (
              <div key={m.t} className="border-t border-neutral-900 py-5">
                <h3 className="font-semibold">{m.t}</h3>
                <p className="mt-1 text-[15px] text-neutral-600">{m.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Preguntas */}
      <section id="preguntas" className="scroll-mt-4 bg-neutral-50">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-5 py-16 sm:px-8 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] md:py-24">
          <H2>Preguntas frecuentes</H2>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {faqs.map((f) => (
              <div key={f.q}>
                <dt className="font-semibold">{f.q}</dt>
                <dd className="mt-1 text-[15px] text-neutral-600">{f.a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Cierre */}
      <section style={{ backgroundColor: RED }} className="text-white">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-5 py-16 sm:px-8 md:flex-row md:items-center md:justify-between md:py-20">
          <div>
            <h2 className="font-display text-[2.2rem] font-extrabold leading-[1.05] tracking-[-0.01em] [font-stretch:92%] [word-spacing:0.04em] sm:text-[2.8rem]">
              Probalo 14 días en tu local
            </h2>
            <p className="mt-2 text-white/85">Sin tarjeta. Si no te sirve, no pagás nada.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Btn href="/login" tone="light">Crear mi cuenta</Btn>
            <Btn href={DEMO_BOOKING_URL} tone="outline" external>Ver la demo</Btn>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-neutral-500 sm:px-8">
        <span>{BRAND_NAME} · Hecho en Mendoza</span>
        <LegalLinks />
      </footer>
    </main>
  );
}
