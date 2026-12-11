"use client";
import { useTransition } from "react";
import { markWhatsappRemindedAction } from "./actions";

/**
 * <a> real (no window.open después de un await): en iPhone, abrir WhatsApp tiene que pasar en el mismo toque,
 * si no Safari lo bloquea. La marca de "recordado" se guarda en paralelo.
 */
export function RemindButton({ bookingId, href, reminded }: { bookingId: string; href: string; reminded: boolean }) {
  const [, start] = useTransition();
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={() => start(() => markWhatsappRemindedAction(bookingId))}
      className={`rounded-md px-2 py-1 font-medium ${reminded ? "border border-emerald-300 text-emerald-800" : "bg-emerald-600 text-white"}`}
    >
      {reminded ? "Recordar de nuevo" : "Recordar por WhatsApp"}
    </a>
  );
}
