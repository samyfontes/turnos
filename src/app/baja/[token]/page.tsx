import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { BRAND_NAME } from "@/lib/brand";
import { db } from "@/lib/db";
import { verifyUnsubscribeToken } from "@/lib/signed-links";
import { setReminderOptOut } from "./actions";

export const metadata = { title: "Recordatorios por email", robots: { index: false } };

async function BajaContent({ params }: PageProps<"/baja/[token]">) {
  await io();
  const { token } = await params;
  const id = verifyUnsubscribeToken(token);
  if (!id) notFound();
  const c = await db.customer.findUnique({ where: { id }, select: { name: true, emailOptOutAt: true, business: { select: { name: true } } } });
  if (!c) notFound();
  const off = Boolean(c.emailOptOutAt);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12 text-center">
      <p className="text-4xl">{off ? "🔕" : "🔔"}</p>
      <h1 className="mt-3 text-2xl font-bold">{off ? "Listo, no te mandamos más recordatorios" : "Recordatorios de turnos"}</h1>
      <p className="mt-2 text-neutral-600">
        {off ? (
          <>
            Ya no vas a recibir recordatorios por email de tus turnos en <strong>{c.business.name}</strong>. Si cancelan o cambian un turno tuyo, te
            vamos a avisar igual.
          </>
        ) : (
          <>
            Hola {c.name.split(" ")[0]}. ¿Querés dejar de recibir por email los recordatorios de tus turnos en <strong>{c.business.name}</strong>?
          </>
        )}
      </p>
      <form action={setReminderOptOut} className="mt-6">
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="optOut" value={off ? "0" : "1"} />
        <button className={`rounded-lg px-5 py-2.5 font-semibold ${off ? "border border-neutral-300" : "bg-neutral-900 text-white"}`}>
          {off ? "Volver a recibirlos" : "Sí, no quiero recordatorios"}
        </button>
      </form>
      {!off && (
        <p className="mt-4 text-xs text-neutral-400">
          Ojo: el recordatorio trae el botón para confirmar o cancelar. Sin él, acordate de avisarle al negocio si no podés ir.
        </p>
      )}
      <p className="mt-10 text-xs text-neutral-400">{BRAND_NAME}</p>
    </main>
  );
}

export default function BajaPage(props: PageProps<"/baja/[token]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BajaContent {...props} />
    </Suspense>
  );
}
