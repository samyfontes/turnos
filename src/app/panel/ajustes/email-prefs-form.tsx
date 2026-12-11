"use client";
import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Card } from "@/components/ui";
import { saveEmailPrefs } from "./actions";

type Prefs = { emailReminders: boolean; emailConfirmations: boolean; ownerEmailAlerts: boolean };

function Toggle({ name, label, hint, checked, onChange }: { name: string; label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4" />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-neutral-500">{hint}</span>
      </span>
    </label>
  );
}

export function EmailPrefsForm({ prefs, optedOut }: { prefs: Prefs; optedOut: number }) {
  const [state, action, pending] = useActionState(saveEmailPrefs, undefined);
  const [v, setV] = useState(prefs);
  const set = (k: keyof Prefs) => (val: boolean) => setV((p) => ({ ...p, [k]: val }));
  return (
    <Card>
      <h2 className="font-semibold">Avisos por email</h2>
      <ActionForm action={action} pending={pending} className="mt-2">
        <div className="divide-y divide-neutral-100">
          <Toggle name="emailReminders" label="Recordatorio antes del turno" hint="24 h antes (o 2 h si reservó el mismo día), con botones para confirmar o cancelar." checked={v.emailReminders} onChange={set("emailReminders")} />
          <Toggle name="emailConfirmations" label="Confirmación al reservar" hint="Le llega al cliente apenas reserva o le cargás el turno." checked={v.emailConfirmations} onChange={set("emailConfirmations")} />
          <Toggle name="ownerEmailAlerts" label="Avisarme cada reserva nueva" hint="Te llega un email cuando alguien reserva por tu link." checked={v.ownerEmailAlerts} onChange={set("ownerEmailAlerts")} />
        </div>
        {!v.emailReminders && (
          <div className="mt-2">
            <Alert kind="info">
              Sin recordatorio vas a tener más faltas: el cliente que no puede ir no cancela, directamente no viene. Si los recordás por WhatsApp, usá el
              botón <strong>&quot;Recordar por WhatsApp&quot;</strong> de la agenda: manda el mismo link para confirmar o cancelar.
            </Alert>
          </div>
        )}
        <p className="mt-2 text-xs text-neutral-500">
          Siempre se avisa cuando cancelás o movés un turno, y cuando se devuelve una seña.
          {optedOut > 0 && ` ${optedOut} ${optedOut === 1 ? "cliente pidió" : "clientes pidieron"} no recibir recordatorios.`}
        </p>
        {state?.ok && !pending && <div className="mt-2"><Alert kind="ok">Guardado.</Alert></div>}
        <SubmitButton variant="secondary" className="mt-3">Guardar</SubmitButton>
      </ActionForm>
    </Card>
  );
}
