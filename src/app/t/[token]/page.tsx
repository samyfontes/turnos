import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { verifyBookingToken } from "@/lib/signed-links";
import { formatDateTime, requestTime } from "@/lib/time";
import { whatsappLink } from "@/lib/phone";
import { Alert, Card, LinkButton, ars } from "@/components/ui";
import { ManageButtons } from "./manage-buttons";

export const metadata = { title: "Tu turno", robots: { index: false } };

async function ManageBookingPageContent({ params, searchParams }: PageProps<"/t/[token]">) {
  await io(); // lo que sigue (DB, reloj) es por request: fuera del static shell
  const { token } = await params;
  const sp = await searchParams;
  const id = verifyBookingToken(token);
  if (!id) notFound();
  const b = await db.booking.findUnique({ where: { id }, include: { business: true, service: true, staff: true, customer: true } });
  if (!b) notFound();

  const tz = b.business.timezone;
  const now = requestTime();
  const future = b.startsAt.getTime() > now;
  const canCancel = b.status === "CONFIRMED" && now < b.startsAt.getTime() - b.business.cancelUntilHours * 3_600_000;
  const intent = sp.accion === "cancelar" ? "cancel" : sp.accion === "confirmar" ? "confirm" : null;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-8">
      {sp.nuevo && b.status === "CONFIRMED" && (
        <div className="mb-4 text-center">
          <p className="text-4xl">✅</p>
          <h1 className="mt-2 text-2xl font-bold">¡Turno reservado!</h1>
          <p className="text-sm text-neutral-500">Te mandamos la confirmación por email.</p>
        </div>
      )}
      {!sp.nuevo && <h1 className="mb-4 text-2xl font-bold">Tu turno</h1>}

      <Card className="space-y-1">
        <p className="text-sm text-neutral-500">{b.business.name}</p>
        <p className="text-lg font-semibold">{b.service.name}</p>
        <p className="capitalize">📅 {formatDateTime(b.startsAt, tz)}</p>
        <p>💈 con {b.staff.name}</p>
        {b.business.address && <p>📍 {b.business.address}</p>}
        <p>💲 {ars(b.priceArs)}</p>
      </Card>

      <div className="mt-4 space-y-3">
        {b.status === "CANCELLED" && <Alert kind="info">Este turno está cancelado.</Alert>}
        {b.status === "COMPLETED" && <Alert kind="info">¡Gracias por venir!</Alert>}
        {b.status === "CONFIRMED" && b.customerConfirmedAt && future && <Alert kind="ok">Confirmaste que venís. ¡Te esperamos!</Alert>}
        {b.status === "CONFIRMED" && future && (
          <ManageButtons
            token={token}
            canConfirm={!b.customerConfirmedAt && !sp.nuevo}
            canCancel={canCancel}
            intent={intent}
            cancelUntilHours={b.business.cancelUntilHours}
          />
        )}
        {b.status === "CANCELLED" && (
          <LinkButton href={`/${b.business.slug}`} className="w-full">Sacar otro turno</LinkButton>
        )}
        {b.business.phone && (
          <a href={whatsappLink(b.business.phone, `Hola! Tengo turno ${formatDateTime(b.startsAt, tz)} a nombre de ${b.customer.name}.`)} target="_blank" className="block text-center text-sm underline">
            Escribirle al negocio por WhatsApp
          </a>
        )}
      </div>
    </main>
  );
}

export default function ManageBookingPage(props: PageProps<"/t/[token]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ManageBookingPageContent {...props} />
    </Suspense>
  );
}
