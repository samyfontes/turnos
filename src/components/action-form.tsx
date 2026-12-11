"use client";
import { createContext, startTransition, useContext, type ComponentProps } from "react";

const PendingContext = createContext(false);
export const useActionPending = () => useContext(PendingContext);

/**
 * Form para server actions con useActionState que NO se vacía al volver con error.
 * (React 19 resetea los <form action={…}> al terminar la acción; si la validación falla,
 * el usuario perdería lo que escribió.) Con éxito, la acción redirige igual.
 */
export function ActionForm({
  action,
  pending,
  children,
  ...props
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & { action: (fd: FormData) => void; pending: boolean }) {
  return (
    <PendingContext value={pending}>
      <form
        {...props}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => action(fd));
        }}
      >
        {children}
      </form>
    </PendingContext>
  );
}
