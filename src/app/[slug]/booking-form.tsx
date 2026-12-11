"use client";
import Link from "next/link";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { bookPublic } from "./actions";
import { Alert, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function BookingForm(props: { slug: string; serviceId: string; staffId: string; startsAt: string; backHref: string }) {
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
      <SubmitButton className="w-full" pendingText="Reservando…">Confirmar turno</SubmitButton>
    </ActionForm>
  );
}
