"use client";
import Link from "next/link";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { bookPublic } from "./actions";
import { Alert, Field, ars } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function BookingForm(props: { slug: string; serviceId: string; staffId: string; startsAt: string; backHref: string; depositArs: number }) {
  const [state, action, pending] = useActionState(bookPublic, undefined);
  return (
    <ActionForm action={action} pending={pending} className="space-y-3">
      <input type="hidden" name="slug" value={props.slug} />
      <input type="hidden" name="serviceId" value={props.serviceId} />
      <input type="hidden" name="staffId" value={props.staffId} />
      <input type="hidden" name="startsAt" value={props.startsAt} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <Field label="Nombre" name="name" required autoComplete="name" />
      <Field label="Celular" name="phone" required inputMode="tel" autoComplete="tel" placeholder="261 512 3456" />
      <Field label="Email" name="email" type="email" required autoComplete="email" hint="Te mandamos la confirmación y un recordatorio." />
      {state?.error && (
        <Alert>
          {state.error}
          {state.slotTaken && (
            <> · <Link href={props.backHref} className="underline">Elegir otro horario</Link></>
          )}
        </Alert>
      )}
      {props.depositArs > 0 && (
        <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900">
          Para confirmar el turno se paga una seña de <strong>{ars(props.depositArs)}</strong> con Mercado Pago. Se descuenta del precio.
          Te guardamos el horario 15 minutos mientras pagás.
        </p>
      )}
      <p className="text-xs text-neutral-500">
        Al reservar aceptás los <Link href="/terminos" className="underline" target="_blank">términos</Link> y que el negocio use tus datos para
        gestionar tu turno (<Link href="/privacidad" className="underline" target="_blank">privacidad</Link>).
      </p>
      <SubmitButton className="w-full" pendingText={props.depositArs > 0 ? "Yendo a Mercado Pago…" : "Reservando…"}>
        {props.depositArs > 0 ? `Reservar y pagar seña (${ars(props.depositArs)})` : "Confirmar turno"}
      </SubmitButton>
    </ActionForm>
  );
}
