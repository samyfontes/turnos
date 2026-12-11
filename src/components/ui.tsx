import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-neutral-900 text-white hover:bg-neutral-800 disabled:bg-neutral-400",
  secondary: "bg-white text-neutral-900 border border-neutral-300 hover:bg-neutral-50",
  ghost: "text-neutral-700 hover:bg-neutral-100",
  danger: "bg-white text-red-700 border border-red-200 hover:bg-red-50",
};
const base =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed";

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export function LinkButton({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...props} />;
}

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-xl border border-neutral-200 bg-white p-4 ${className}`} {...props} />;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-neutral-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, ...props }: ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input className="field" {...props} />
      {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
    </label>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "ok" | "info"; children: ReactNode }) {
  const styles = {
    error: "bg-red-50 text-red-800 border-red-200",
    ok: "bg-emerald-50 text-emerald-800 border-emerald-200",
    info: "bg-neutral-50 text-neutral-700 border-neutral-200",
  };
  return <div className={`rounded-lg border px-3 py-2 text-sm ${styles[kind]}`}>{children}</div>;
}

export const ars = (n: number) => `$${n.toLocaleString("es-AR")}`;

/** Placeholder mientras llega el contenido dinámico (Cache Components + Suspense). */
export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-lg animate-pulse space-y-3 px-4 py-6" aria-busy="true" aria-label="Cargando">
      <div className="h-7 w-1/2 rounded bg-neutral-200" />
      <div className="h-4 w-1/3 rounded bg-neutral-200" />
      <div className="h-20 rounded-xl bg-neutral-200" />
      <div className="h-20 rounded-xl bg-neutral-200" />
    </div>
  );
}
