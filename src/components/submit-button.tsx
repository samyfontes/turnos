"use client";
import { useFormStatus } from "react-dom";
import { Button } from "./ui";
import { useActionPending } from "./action-form";
import type { ComponentProps } from "react";

export function SubmitButton({ children, pendingText, ...props }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const status = useFormStatus();
  const actionPending = useActionPending();
  const pending = status.pending || actionPending;
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending ? (pendingText ?? "Guardando…") : children}
    </Button>
  );
}
