import { io } from "next/cache";
import { requireBusiness } from "@/lib/tenant";
import { billingState, publicBooking } from "@/lib/billing";
import { billingPaymentInfo, CONTACT_EMAIL } from "@/lib/brand";
import { localDateOf, requestTime } from "@/lib/time";

const fmt = (d: Date, tz: string) => localDateOf(d, tz).split("-").reverse().slice(0, 2).join("/");
const DAY = 86_400_000;

/** Cómo pagar: lo que haya configurado (link, alias/CBU) o, si no, a quién escribir. */
function HowToPay() {
  const p = billingPaymentInfo();
  if (!p.paymentLink && !p.alias && !p.cbu) {
    return <p className="mt-1">{CONTACT_EMAIL ? <>Escribinos a <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> para pagar.</> : "Escribinos para pagar."}</p>;
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      {p.paymentLink && (
        <a href={p.paymentLink} target="_blank" rel="noreferrer" className="rounded-lg bg-neutral-900 px-3 py-1.5 font-medium text-white">
          Pagar
        </a>
      )}
      {p.alias && <span>Alias: <strong className="select-all">{p.alias}</strong></span>}
      {p.cbu && <span>CBU: <strong className="select-all">{p.cbu}</strong></span>}
      {p.holder && <span className="text-xs opacity-80">a nombre de {p.holder}</span>}
    </div>
  );
}

/**
 * Aviso de la prueba o el pago: 3 días antes de que termine la prueba, al vencer (la página sigue 7 días)
 * y cuando la página pública quedó pausada. El dueño ve cómo pagar; un profesional solo ve que está pausada.
 */
export async function BillingBanner() {
  await io();
  const { business, isOwner } = await requireBusiness();
  const sub = business.subscription;
  const now = new Date(requestTime());
  const tz = business.timezone;
  const state = billingState(sub, now);
  const pb = publicBooking(sub, now);

  let tone: "warn" | "bad";
  let text: React.ReactNode;
  if (!pb.open) {
    tone = "bad";
    text =
      state === "CANCELLED"
        ? "Tu cuenta está dada de baja: tus clientes no pueden sacar turnos online."
        : "Tu página de turnos está pausada: tus clientes no pueden reservar online. Se reactiva apenas registremos tu pago.";
  } else if (pb.pausesAt && pb.overdueSince) {
    tone = "bad";
    text = (
      <>
        {state === "TRIAL_EXPIRED" ? "Tu prueba gratis terminó" : "Tu pago venció"} el {fmt(pb.overdueSince, tz)}. Tu página de turnos sigue andando hasta el{" "}
        <strong>{fmt(pb.pausesAt, tz)}</strong>; después se pausa hasta que pagues.
      </>
    );
  } else if (state === "TRIAL" && sub && sub.trialEndsAt.getTime() - now.getTime() <= 3 * DAY) {
    tone = "warn";
    text = <>Tu prueba gratis termina el <strong>{fmt(sub.trialEndsAt, tz)}</strong>. Para seguir usando la agenda, pagá el plan.</>;
  } else {
    return null;
  }

  if (!isOwner) {
    if (pb.open) return null;
    return <div className="bg-red-50 px-4 py-2 text-center text-sm text-red-800">La página de turnos está pausada. Avisale al dueño del negocio.</div>;
  }
  return (
    <div className={`px-4 py-3 text-sm ${tone === "bad" ? "bg-red-50 text-red-900" : "bg-amber-50 text-amber-900"}`}>
      <div className="mx-auto max-w-3xl">
        <p>{text}</p>
        <HowToPay />
      </div>
    </div>
  );
}
