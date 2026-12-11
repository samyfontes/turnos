"use client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Card } from "@/components/ui";
import { moveBookingAction } from "./actions";

type StaffSlots = { staffId: string; staffName: string; slots: string[] };

export function MoveForm(props: {
  bookingId: string;
  date: string;
  staff: { id: string; name: string }[];
  currentStaffId: string;
  availability: StaffSlots[];
  hasEmail: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(moveBookingAction, undefined);
  const [staffId, setStaffId] = useState(props.currentStaffId);
  const [time, setTime] = useState("");
  const multiStaff = props.staff.length > 1;

  return (
    <Card>
      <label className="block">
        <span className="label">Día</span>
        <input
          className="field"
          type="date"
          value={props.date}
          onChange={(e) => e.target.value && router.replace(`?fecha=${e.target.value}`, { scroll: false })}
        />
      </label>

      <ActionForm action={action} pending={pending} className="mt-4 space-y-4">
        <input type="hidden" name="bookingId" value={props.bookingId} />
        <input type="hidden" name="date" value={props.date} />
        <input type="hidden" name="staffId" value={staffId} />

        <div className="space-y-3">
          {props.availability.map((a) => (
            <div key={a.staffId}>
              {multiStaff && <p className="mb-1 text-sm font-medium">{a.staffName}</p>}
              {a.slots.length === 0 ? (
                <p className="text-sm text-neutral-400">Sin horarios libres este día.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {a.slots.map((s) => {
                    const on = time === s && staffId === a.staffId;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setTime(s);
                          setStaffId(a.staffId);
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-sm tabular-nums ${on ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 hover:border-neutral-500"}`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        <details className="text-sm">
          <summary className="cursor-pointer text-neutral-500">Otro horario (fuera de agenda)</summary>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {multiStaff && (
              <select className="field" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
                {props.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            <input className="field" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </details>
        <input type="hidden" name="time" value={time} />

        {props.hasEmail && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="notify" defaultChecked />
            Avisarle al cliente por email
          </label>
        )}
        {state?.error && <Alert>{state.error}</Alert>}
        <SubmitButton className="w-full" disabled={!time} pendingText="Moviendo…">
          {time ? `Mover a las ${time}` : "Elegí un horario"}
        </SubmitButton>
      </ActionForm>
    </Card>
  );
}
