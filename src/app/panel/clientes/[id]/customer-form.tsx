"use client";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Field } from "@/components/ui";
import { updateCustomerAction } from "./actions";

export function CustomerForm({ c }: { c: { id: string; name: string; email: string | null; notes: string | null } }) {
  const [state, action, pending] = useActionState(updateCustomerAction, undefined);
  return (
    <ActionForm action={action} pending={pending} className="space-y-3">
      <input type="hidden" name="id" value={c.id} />
      <Field label="Nombre" name="name" required defaultValue={c.name} autoComplete="off" />
      <Field label="Email" name="email" type="email" defaultValue={c.email ?? ""} autoComplete="off" />
      <label className="block">
        <span className="label">Notas (solo las ves vos)</span>
        <textarea className="field min-h-24" name="notes" maxLength={1000} defaultValue={c.notes ?? ""} placeholder="Ej: degradé bajo con 1, barba con navaja. Le gusta charlar de fútbol." />
      </label>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && !pending && <Alert kind="ok">Guardado.</Alert>}
      <SubmitButton variant="secondary">Guardar</SubmitButton>
    </ActionForm>
  );
}
