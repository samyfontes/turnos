"use client";
import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert } from "@/components/ui";
import { sendAction, updatePlanAction } from "./actions";

export type PlanValues = {
  businessId: string;
  plan: "FIXED" | "PER_BOOKING";
  priceArs: number;
  perBookingArs: number;
  includedBookings: number;
  capArs: number | null;
  whatsappAutoArs: number;
  discountPct: number;
  discountUntil: string;
};

export function PlanForm({ v }: { v: PlanValues }) {
  const [state, action, pending] = useActionState(updatePlanAction, undefined);
  const [plan, setPlan] = useState(v.plan);
  const num = (name: string, label: string, value: number | null | string, hint?: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <input className="field" name={name} inputMode="numeric" defaultValue={value ?? ""} placeholder={hint} />
    </label>
  );
  return (
    <ActionForm action={action} pending={pending} className="space-y-3">
      <input type="hidden" name="businessId" value={v.businessId} />
      <div className="flex gap-2 text-sm">
        {(["FIXED", "PER_BOOKING"] as const).map((p) => (
          <label key={p} className={`flex-1 cursor-pointer whitespace-nowrap rounded-lg border px-3 py-2 text-center ${plan === p ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}>
            <input type="radio" name="plan" value={p} checked={plan === p} onChange={() => setPlan(p)} className="sr-only" />
            {p === "FIXED" ? "Fijo mensual" : "Por turno"}
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {num("priceArs", plan === "FIXED" ? "Precio por mes" : "Precio fijo (y tope si no ponés otro)", v.priceArs)}
        {plan === "PER_BOOKING" && (
          <>
            {num("perBookingArs", "Por turno online", v.perBookingArs)}
            {num("includedBookings", "Turnos gratis por mes", v.includedBookings)}
            {num("capArs", "Tope mensual (0 = sin tope)", v.capArs, "vacío = precio fijo")}
          </>
        )}
        {plan === "FIXED" && (
          <>
            <input type="hidden" name="perBookingArs" value={v.perBookingArs} />
            <input type="hidden" name="includedBookings" value={v.includedBookings} />
            <input type="hidden" name="capArs" value={v.capArs ?? ""} />
          </>
        )}
        {num("whatsappAutoArs", "Por WhatsApp automático", v.whatsappAutoArs)}
        {num("discountPct", "Descuento %", v.discountPct)}
        <label className="block">
          <span className="label">Descuento hasta</span>
          <input className="field" type="date" name="discountUntil" defaultValue={v.discountUntil} />
        </label>
      </div>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && !pending && <Alert kind="ok">{state.ok}</Alert>}
      <SubmitButton variant="secondary">Guardar plan</SubmitButton>
    </ActionForm>
  );
}

export function SendEmailButton({ statementId }: { statementId: string }) {
  const [state, action, pending] = useActionState(sendAction, undefined);
  return (
    <ActionForm action={action} pending={pending} className="inline">
      <input type="hidden" name="statementId" value={statementId} />
      <button disabled={pending} className="rounded-md border border-neutral-300 px-2 py-1 text-xs font-medium disabled:opacity-50">
        {pending ? "Enviando…" : state?.ok ? "✓ Enviada" : "Mandar por email"}
      </button>
      {state?.error && <span className="ml-2 text-xs text-red-700">{state.error}</span>}
    </ActionForm>
  );
}

/** Botón de form con confirmación ("¿Seguro?") para acciones que tocan plata o estado. */
export function ConfirmButton({ message, className, children }: { message: string; className: string; children: React.ReactNode }) {
  return (
    <button
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
