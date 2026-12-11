"use client";
import { useActionState } from "react";
import { Alert } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { inviteAction, revokeAccessAction } from "./actions";

export function InviteForm({ staffId, staffName, resend }: { staffId: string; staffName: string; resend?: string }) {
  const [state, action] = useActionState(inviteAction, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="staffId" value={staffId} />
      <div className="flex gap-2">
        <input className="field" type="email" name="email" required defaultValue={resend} placeholder={`Email de ${staffName}`} aria-label={`Email de ${staffName}`} />
        <SubmitButton variant="secondary">{resend ? "Reenviar" : "Invitar"}</SubmitButton>
      </div>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert kind="ok">{state.ok}</Alert>}
    </form>
  );
}

export function RevokeButton({ staffId, staffName }: { staffId: string; staffName: string }) {
  return (
    <form
      action={revokeAccessAction}
      onSubmit={(e) => {
        if (!window.confirm(`¿Quitarle el acceso a ${staffName}? Deja de poder entrar ya mismo. Sus turnos quedan.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="staffId" value={staffId} />
      <button className="text-xs text-red-700 underline">Quitar acceso</button>
    </form>
  );
}
