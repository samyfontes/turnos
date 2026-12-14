"use client";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { createBusiness } from "./actions";
import { Alert, Field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

export function OnboardingForm({ defaultOwnerName }: { defaultOwnerName: string }) {
  const [state, action, pending] = useActionState(createBusiness, undefined);
  return (
    <ActionForm action={action} pending={pending} className="space-y-4">
      <Field label="Nombre del negocio" name="name" required placeholder="Barbería Don Pepe" />
      <Field label="Tu nombre" name="ownerName" required defaultValue={defaultOwnerName} placeholder="Pepe" hint="Así te ven tus clientes al elegir profesional." />
      <Field label="WhatsApp del local (opcional)" name="phone" inputMode="tel" placeholder="261 512 3456" />
      <Field label="Dirección (opcional)" name="address" placeholder="Av. San Martín 123, Godoy Cruz" />
      {state?.error && <Alert>{state.error}</Alert>}
      <SubmitButton className="w-full" pendingText="Creando…">Crear mi agenda</SubmitButton>
    </ActionForm>
  );
}
