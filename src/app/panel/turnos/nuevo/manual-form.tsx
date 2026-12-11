"use client";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { createManualBooking } from "./actions";
import { Alert, Card, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

type Opt = { id: string; name: string };

export function ManualBookingForm({
  services,
  staff,
  defaultDate,
  customer,
}: {
  services: (Opt & { durationMinutes: number })[];
  staff: Opt[];
  defaultDate: string;
  customer?: { name: string; phone: string; email: string };
}) {
  const [state, action, pending] = useActionState(createManualBooking, undefined);
  return (
    <Card>
      <ActionForm action={action} pending={pending} className="space-y-3">
        <label className="block">
          <span className="label">Servicio</span>
          <select className="field" name="serviceId" required>
            {services.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.durationMinutes} min)</option>
            ))}
          </select>
        </label>
        {staff.length > 1 ? (
          <label className="block">
            <span className="label">Con</span>
            <select className="field" name="staffId" required>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        ) : (
          <input type="hidden" name="staffId" value={staff[0]?.id} />
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Día" name="date" type="date" required defaultValue={defaultDate} />
          <Field label="Hora" name="time" type="time" required step={300} />
        </div>
        <Field label="Cliente" name="name" required placeholder="Nombre" autoComplete="off" defaultValue={customer?.name} />
        <Field label="Teléfono" name="phone" required inputMode="tel" placeholder="261 512 3456" autoComplete="off" defaultValue={customer?.phone} />
        <Field label="Email (opcional)" name="email" type="email" hint="Si lo cargás, le llega la confirmación y el recordatorio." autoComplete="off" defaultValue={customer?.email} />
        {state?.error && <Alert>{state.error}</Alert>}
        <SubmitButton className="w-full">Guardar turno</SubmitButton>
      </ActionForm>
    </Card>
  );
}
