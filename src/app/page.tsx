import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { LinkButton } from "@/components/ui";
import { BRAND_NAME, DEMO_BOOKING_URL } from "@/lib/brand";
import { LegalLinks } from "@/components/legal";

/** Captura real de la app dentro de un marco de celular. */
function Phone({ src, alt, className = "", preload = false }: { src: string; alt: string; className?: string; preload?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-[2rem] border-[6px] border-neutral-900 bg-white shadow-xl ${className}`}>
      <Image src={src} alt={alt} width={780} height={1328} preload={preload} sizes="(min-width: 640px) 260px, 60vw" className="h-auto w-full" />
    </div>
  );
}

function Section({ id, eyebrow, title, children }: { id?: string; eyebrow?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-5xl scroll-mt-16 px-5 py-14">
      {eyebrow && <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">{eyebrow}</p>}
      <h2 className="mt-1 max-w-2xl text-2xl font-bold leading-tight sm:text-3xl">{title}</h2>
      {children}
    </section>
  );
}

function Check({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
        ✓
      </span>
      <span>{children}</span>
    </li>
  );
}

const pains = [
  { t: "Clientes que no vienen", d: "Un turno vacío es plata que no vuelve. Y casi nunca avisan." },
  { t: "WhatsApp todo el día", d: "Contestar horarios mientras atendés, a la noche y el domingo." },
  { t: "Agenda en un cuaderno", d: "Turnos pisados, nombres que no se entienden y nada de historial." },
];

const steps = [
  { n: "1", t: "Elige el servicio", d: "Con precio y duración. Sin descargar nada ni crear cuenta.", src: "/landing/reserva-servicio.webp" },
  { n: "2", t: "Elige quién y cuándo", d: "Solo ve los horarios libres de verdad, de cada profesional.", src: "/landing/reserva-horario.webp" },
  { n: "3", t: "Deja sus datos", d: "Nombre y celular. Si el servicio tiene seña, la paga con Mercado Pago.", src: "/landing/reserva-datos.webp" },
];

const features = [
  { t: "Recordatorio automático", d: "Les llega un aviso antes del turno para confirmar o cancelar. Si cancelan, el horario se libera solo." },
  { t: "Recordar por WhatsApp", d: "Un botón abre tu WhatsApp con el mensaje ya escrito para ese cliente." },
  { t: "Sin dobles turnos", d: "Dos clientes no pueden quedarse con el mismo horario, aunque reserven al mismo tiempo." },
  { t: "Feriados y vacaciones", d: "Cerrás el local o bloqueás los francos de un profesional y nadie reserva esos días." },
  { t: "Tus reglas", d: "Cuánto antes pueden reservar, hasta qué fecha, y hasta cuántas horas antes pueden cancelar." },
  { t: "Funciona como una app", d: "La instalás en el celular desde el navegador. Sin tiendas ni actualizaciones." },
];

const faqs = [
  { q: "¿Mis clientes tienen que descargar algo?", a: "No. Reservan desde tu link en el navegador, con nombre y celular." },
  { q: "¿Y los que me siguen pidiendo por WhatsApp?", a: "Los seguís atendiendo igual: les pasás el link, o cargás vos el turno en segundos desde el panel." },
  { q: "¿Tengo que cobrar seña?", a: "No, es opcional y por servicio. Podés ponerla solo en los servicios largos o caros." },
  { q: "¿La plata de la seña pasa por ustedes?", a: "No. Va directo a tu cuenta de Mercado Pago. Si cancelás vos o el cliente cancela a tiempo, se le devuelve sola." },
  { q: "¿Mis empleados ven a todos mis clientes?", a: "Vos elegís: que cada uno vea solo sus turnos y sus clientes, o que vean la agenda de todos (útil para la recepción)." },
  { q: "¿Qué pasa cuando termina la prueba?", a: "Te avisamos antes de que termine. No pedimos tarjeta, así que nada se cobra solo: si no seguís, no pagás." },
];

export default function Home() {
  return (
    <main className="flex-1 bg-white">
      <header className="sticky top-0 z-10 border-b border-neutral-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-3">
          <span className="font-bold">{BRAND_NAME}</span>
          <nav className="flex items-center gap-4 text-sm">
            <a href="#como-funciona" className="hidden text-neutral-600 hover:text-neutral-900 sm:inline">Cómo funciona</a>
            <a href="#preguntas" className="hidden text-neutral-600 hover:text-neutral-900 sm:inline">Preguntas</a>
            <Link href="/login" className="font-medium underline">Entrar</Link>
          </nav>
        </div>
      </header>

      {/* Portada */}
      <section className="mx-auto grid max-w-5xl items-center gap-12 px-5 pb-16 pt-10 md:grid-cols-[1fr_auto] md:pt-16">
        <div>
          <p className="mb-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
            Para barberías y estéticas de Mendoza
          </p>
          <h1 className="max-w-xl text-4xl font-bold leading-tight sm:text-5xl">Menos faltas. Menos WhatsApp. Más sillones ocupados.</h1>
          <p className="mt-4 max-w-lg text-lg text-neutral-600">
            Tus clientes sacan turno solos desde un link, les llega el recordatorio, y vos te dedicás a atender.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <LinkButton href="/login">Probar 14 días gratis</LinkButton>
            <LinkButton href={DEMO_BOOKING_URL} variant="secondary" target="_blank" rel="noopener">
              Ver cómo reserva un cliente ↗
            </LinkButton>
          </div>
          <p className="mt-3 text-sm text-neutral-500">Sin tarjeta. Lo armás en 5 minutos.</p>
        </div>
        <div className="relative mx-auto w-56 sm:w-64">
          <Phone src="/landing/panel-agenda.webp" alt="La agenda del día en el panel del negocio" preload />
          <div className="absolute -bottom-5 -left-12 hidden rounded-xl border border-neutral-200 bg-white px-3 py-2 text-sm shadow-lg sm:block">
            <span className="font-semibold">Nueva reserva</span>
            <span className="block text-xs text-neutral-500">Corte + barba · mañana 11:15</span>
          </div>
        </div>
      </section>

      {/* El problema */}
      <section className="bg-neutral-50">
        <div className="mx-auto grid max-w-5xl gap-6 px-5 py-10 sm:grid-cols-3">
          {pains.map((p) => (
            <div key={p.t}>
              <h2 className="font-semibold">{p.t}</h2>
              <p className="mt-1 text-sm text-neutral-600">{p.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Cómo reserva el cliente */}
      <Section id="como-funciona" eyebrow="Para tus clientes" title="Un link en tu Instagram y reservan solos, a cualquier hora">
        <p className="mt-3 max-w-xl text-neutral-600">
          Lo ponés en la bio y en la respuesta automática de WhatsApp. Reservar les lleva menos de un minuto.
        </p>
        <ol className="mt-8 grid gap-10 sm:grid-cols-3 sm:gap-8">
          {steps.map((s) => (
            <li key={s.n}>
              <Phone src={s.src} alt={s.t} className="mx-auto w-56 sm:w-full" />
              <div className="mt-4 flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-sm font-bold text-white">{s.n}</span>
                <div>
                  <h3 className="font-semibold">{s.t}</h3>
                  <p className="text-sm text-neutral-600">{s.d}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-sm">
          <a href={DEMO_BOOKING_URL} target="_blank" rel="noopener" className="font-medium underline">
            Probalo vos en la barbería de demo ↗
          </a>
          <span className="text-neutral-500"> · los pagos son de prueba</span>
        </p>
      </Section>

      {/* El panel del dueño */}
      <div className="bg-neutral-50">
        <Section eyebrow="Para vos" title="Tu agenda y tus clientes, en el celular">
          <div className="mt-8 grid items-center gap-10 md:grid-cols-[auto_1fr]">
            <div className="mx-auto flex gap-4">
              <Phone src="/landing/panel-nuevo.webp" alt="Cargar un turno a mano" className="w-36 sm:w-52" />
              <Phone src="/landing/panel-cliente.webp" alt="Ficha de un cliente con visitas, gasto y notas" className="w-36 sm:w-52" />
            </div>
            <ul className="space-y-3 text-neutral-700">
              <Check>Ves el día de un vistazo y marcás quién vino y quién faltó.</Check>
              <Check>Cargás en segundos los turnos que te piden por WhatsApp o en el local.</Check>
              <Check>Movés o cancelás un turno y al cliente le llega el aviso.</Check>
              <Check>Cada cliente tiene su ficha: visitas, cuánto gastó, faltas y tus notas.</Check>
              <Check>Ves cuántos turnos de mañana siguen sin confirmar, para recordarles.</Check>
            </ul>
          </div>
        </Section>
      </div>

      {/* Seña */}
      <section className="mx-auto max-w-5xl px-5 py-14">
        <div className="grid items-center gap-8 rounded-3xl bg-neutral-900 p-8 text-white md:grid-cols-[1fr_auto] md:p-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-400">Opcional</p>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">Cobrá seña con Mercado Pago</h2>
            <p className="mt-3 max-w-lg text-neutral-300">
              Conectás tu cuenta en un clic y el cliente paga la seña al reservar. La plata va directo a tu Mercado Pago.
            </p>
            <ul className="mt-5 space-y-2 text-sm text-neutral-200">
              <li>· El que falta pierde la seña, no vos.</li>
              <li>· Si cancela a tiempo o cancelás vos, se le devuelve sola.</li>
              <li>· Si no paga en 15 minutos, el horario se libera.</li>
              <li>· Vos elegís en qué servicios y de cuánto.</li>
            </ul>
          </div>
          <div className="mx-auto w-48 md:w-56">
            <Phone src="/landing/reserva-datos.webp" alt="Reserva con seña de Mercado Pago" className="border-neutral-700" />
          </div>
        </div>
      </section>

      {/* Equipo */}
      <div className="bg-neutral-50">
        <Section eyebrow="Para tu equipo" title="Cada profesional con su horario, y tus clientes a salvo">
          <div className="mt-8 grid items-center gap-10 md:grid-cols-[1fr_auto]">
            <ul className="space-y-3 text-neutral-700">
              <Check>Horario propio por profesional, con turno partido.</Check>
              <Check>Francos y vacaciones: esos días nadie reserva con esa persona.</Check>
              <Check>Cada uno ve su agenda en su celular y marca quién vino.</Check>
              <Check>Si querés, cada uno ve solo sus clientes: nadie se lleva la lista del local.</Check>
            </ul>
            <div className="mx-auto w-48 sm:w-56">
              <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl">
                <Image src="/landing/equipo-horario.webp" alt="Horario de un profesional con turno partido" width={716} height={1476} sizes="224px" className="h-auto w-full" />
              </div>
            </div>
          </div>
        </Section>
      </div>

      {/* Todo lo demás */}
      <Section title="Y además">
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.t} className="rounded-xl border border-neutral-200 bg-white p-5">
              <h3 className="font-semibold">{f.t}</h3>
              <p className="mt-1 text-sm text-neutral-600">{f.d}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Preguntas */}
      <div className="bg-neutral-50">
        <Section id="preguntas" title="Preguntas frecuentes">
          <div className="mt-6 divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white">
            {faqs.map((f) => (
              <details key={f.q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium">
                  {f.q}
                  <span aria-hidden className="text-xl leading-none text-neutral-400 transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-sm text-neutral-600">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>
      </div>

      {/* Cierre */}
      <section className="mx-auto max-w-5xl px-5 py-16 text-center">
        <h2 className="text-2xl font-bold sm:text-3xl">Probalo 14 días gratis</h2>
        <p className="mx-auto mt-2 max-w-md text-neutral-600">Sin tarjeta. En 5 minutos tenés tu link para compartir.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <LinkButton href="/login">Crear mi cuenta</LinkButton>
          <LinkButton href={DEMO_BOOKING_URL} variant="secondary" target="_blank" rel="noopener">
            Ver la demo ↗
          </LinkButton>
        </div>
      </section>

      <footer className="border-t border-neutral-200 py-6 text-center text-xs text-neutral-400">
        {BRAND_NAME} · Hecho en Mendoza · <LegalLinks />
      </footer>
    </main>
  );
}
