"use client";
import { useState } from "react";

export function ShareLink({ url, businessName }: { url: string; businessName: string }) {
  const [copied, setCopied] = useState(false);
  const text = `¡Ahora podés sacar turno en ${businessName} desde acá! 👉 ${url}`;
  return (
    <div className="flex items-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-white px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">Tu link de turnos</p>
        <p className="truncate text-sm font-medium">{url.replace(/^https?:\/\//, "")}</p>
      </div>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="rounded-md border border-neutral-300 px-2 py-1 text-xs font-medium"
      >
        {copied ? "¡Copiado!" : "Copiar"}
      </button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white"
      >
        Compartir
      </a>
    </div>
  );
}
