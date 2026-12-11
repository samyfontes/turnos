"use client";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="rounded-md border border-neutral-300 px-2 py-1 font-medium text-neutral-600 print:hidden">
      Imprimir / PDF
    </button>
  );
}
