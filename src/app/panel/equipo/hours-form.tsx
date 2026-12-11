"use client";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { saveHours } from "./actions";
import { Alert } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function HoursForm({ staffId, days }: { staffId: string; days: { weekday: number; name: string; value: string }[] }) {
  const [state, action, pending] = useActionState(saveHours, undefined);
  return (
    <ActionForm action={action} pending={pending} className="space-y-2">
      <input type="hidden" name="staffId" value={staffId} />
      {days.map((d) => (
        <label key={d.weekday} className="flex items-center gap-3">
          <span className="w-20 shrink-0 text-sm capitalize text-neutral-600">{d.name}</span>
          <input className="field py-2 text-sm" name={`day${d.weekday}`} defaultValue={d.value} placeholder="Cerrado" />
        </label>
      ))}
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert kind="ok">Horario guardado.</Alert>}
      <SubmitButton>Guardar horario</SubmitButton>
    </ActionForm>
  );
}
