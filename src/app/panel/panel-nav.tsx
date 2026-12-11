"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/panel", label: "Agenda", icon: "📅" },
  { href: "/panel/turnos/nuevo", label: "Nuevo", icon: "➕" },
  { href: "/panel/clientes", label: "Clientes", icon: "🧑" },
  { href: "/panel/servicios", label: "Servicios", icon: "✂️" },
  { href: "/panel/equipo", label: "Equipo", icon: "👥" },
  { href: "/panel/ajustes", label: "Ajustes", icon: "⚙️" },
];

/** Lee la URL: en rutas dinámicas es dato del request, así que el layout lo envuelve en <Suspense> con PanelNavView de fallback. */
export function PanelNav({ variant }: { variant: "top" | "bottom" }) {
  return <PanelNavView variant={variant} path={usePathname()} />;
}

export function PanelNavView({ variant, path }: { variant: "top" | "bottom"; path: string | null }) {
  const active = (href: string) => (path === null ? false : href === "/panel" ? path === "/panel" : path.startsWith(href));

  if (variant === "top")
    return (
      <nav className="mx-auto hidden max-w-3xl gap-1 px-4 pb-2 md:flex">
        {items.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${active(i.href) ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100"}`}
          >
            {i.label}
          </Link>
        ))}
      </nav>
    );

  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-6 border-t border-neutral-200 bg-white md:hidden">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active(i.href) ? "text-neutral-900" : "text-neutral-400"}`}
        >
          <span className="text-lg leading-none">{i.icon}</span>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
