"use client";
import { useActionState, useState } from "react";
import { manageBooking } from "./actions";
import { Alert, Button } from "@/components/ui";

/**
 * Las acciones son POST con botón explícito: los links de los emails solo abren esta página.
 * (Los antivirus de correo "visitan" los links; si el GET cancelara, se cancelarían turnos solos.)
 */
export function ManageButtons(props: { token: string; canConfirm: boolean; canCancel: boolean; intent: "cancel" | "confirm" | null; cancelUntilHours: number; refundNote?: string }) {
  const [state, action, pending] = useActionState(manageBooking, undefined);
  const [askCancel, setAskCancel] = useState(props.intent === "cancel");

  return (
    <div className="space-y-3">
      {state?.error && <Alert>{state.error}</Alert>}
      {props.canConfirm && !askCancel && (
        <form action={action}>
          <input type="hidden" name="token" value={props.token} />
          <input type="hidden" name="op" value="confirm" />
          <Button className="w-full" disabled={pending}>Sí, voy 👍</Button>
        </form>
      )}
      {props.canCancel ? (
        askCancel ? (
          <form action={action} className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="text-sm text-red-900">¿Seguro que querés cancelar? El horario queda libre para otra persona. {props.refundNote}</p>
            <input type="hidden" name="token" value={props.token} />
            <input type="hidden" name="op" value="cancel" />
            <div className="flex gap-2">
              <Button variant="danger" className="flex-1" disabled={pending}>Sí, cancelar</Button>
              <Button type="button" variant="secondary" className="flex-1" onClick={() => setAskCancel(false)}>No</Button>
            </div>
          </form>
        ) : (
          <Button variant="ghost" className="w-full" onClick={() => setAskCancel(true)}>No puedo ir, cancelar turno</Button>
        )
      ) : (
        <p className="text-center text-xs text-neutral-500">
          Ya no se puede cancelar online (hasta {props.cancelUntilHours} h antes). Avisale al negocio.
        </p>
      )}
    </div>
  );
}
