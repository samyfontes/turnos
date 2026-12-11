"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert } from "@/components/ui";
import { addClosure } from "./actions";

export function ClosureForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(addClosure, undefined);
  const [partial, setPartial] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset(); // guardado: queda vacío para cargar otro
  }, [state]);
  return (
    <ActionForm ref={formRef} action={action} pending={pending} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="label">Desde</span>
          <input className="field" type="date" name="from" required min={today} />
        </label>
        <label className="block">
          <span className="label">Hasta (opcional)</span>
          <input className="field" type="date" name="to" min={today} />
        </label>
        {partial && (
          <>
            <label className="block">
              <span className="label">Cierra a las</span>
              <input className="field" type="time" name="fromTime" step={900} />
            </label>
            <label className="block">
              <span className="label">Abre a las</span>
              <input className="field" type="time" name="toTime" step={900} />
            </label>
          </>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm text-neutral-600">
        <input type="checkbox" checked={partial} onChange={(e) => setPartial(e.target.checked)} />
        Solo una parte del día (ej: el 24 cerrás a las 14)
      </label>
      <input className="field" name="reason" placeholder="Motivo (opcional): Vacaciones, Fiestas…" maxLength={80} />
      {state?.error && <Alert>{state.error}</Alert>}
      <SubmitButton variant="secondary" pendingText="Cerrando…">Cerrar el local</SubmitButton>
    </ActionForm>
  );
}
