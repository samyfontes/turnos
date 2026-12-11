"use client";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { saveSettings } from "./actions";
import { Alert, Card, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

type B = {
  name: string; slug: string; phone: string | null; address: string | null;
  instagram: string | null; description: string | null;
  minNoticeMinutes: number; maxDaysAhead: number; cancelUntilHours: number; slotStepMinutes: number;
};

export function SettingsForm({ business: b, appUrl }: { business: B; appUrl: string }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  return (
    <ActionForm action={action} pending={pending} className="space-y-4">
      <Card className="space-y-3">
        <h2 className="font-semibold">Tu negocio</h2>
        <Field label="Nombre" name="name" required defaultValue={b.name} />
        <Field label="Link de turnos" name="slug" required defaultValue={b.slug} hint={`${appUrl.replace(/^https?:\/\//, "")}/${b.slug}`} />
        <Field label="WhatsApp" name="phone" inputMode="tel" defaultValue={b.phone ?? ""} />
        <Field label="Dirección" name="address" defaultValue={b.address ?? ""} placeholder="Av. San Martín 1234, Godoy Cruz" />
        <Field label="Instagram" name="instagram" defaultValue={b.instagram ? `@${b.instagram}` : ""} placeholder="@tubarberia" />
        <label className="block">
          <span className="label">Presentación (opcional)</span>
          <textarea className="field" name="description" rows={2} maxLength={280} defaultValue={b.description ?? ""} placeholder="Cortes clásicos y fade. Atendemos con turno." />
        </label>
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">Reglas de reserva</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Anticipación mínima (min)" name="minNoticeMinutes" type="number" min={0} defaultValue={b.minNoticeMinutes} />
          <Field label="Hasta cuántos días adelante" name="maxDaysAhead" type="number" min={1} defaultValue={b.maxDaysAhead} />
          <Field label="Cancelar hasta (horas antes)" name="cancelUntilHours" type="number" min={0} defaultValue={b.cancelUntilHours} />
          <label className="block">
            <span className="label">Turnos cada</span>
            <select className="field" name="slotStepMinutes" defaultValue={b.slotStepMinutes}>
              {[10, 15, 20, 30, 60].map((n) => <option key={n} value={n}>{n} min</option>)}
            </select>
          </label>
        </div>
      </Card>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert kind="ok">Guardado.</Alert>}
      <SubmitButton>Guardar cambios</SubmitButton>
    </ActionForm>
  );
}
