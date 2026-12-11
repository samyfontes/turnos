import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Alert, LinkButton, PageSkeleton } from "@/components/ui";
import { LoginForm } from "@/app/login/login-form";
import { LogoutButton } from "@/app/panel/ajustes/logout-button";
import { getSession } from "@/lib/auth";
import { BRAND_NAME } from "@/lib/brand";
import { db } from "@/lib/db";
import { verifyInviteToken } from "@/lib/signed-links";
import { requestTime } from "@/lib/time";

export const metadata = { title: "Invitación", robots: { index: false } };

async function InvitacionContent({ params }: PageProps<"/invitacion/[token]">) {
  await io();
  const { token } = await params;
  const id = verifyInviteToken(token);
  if (!id) notFound();
  const invite = await db.staffInvite.findUnique({
    where: { id },
    include: { business: { select: { name: true } }, staff: { select: { name: true } } },
  });
  if (!invite) notFound();
  const session = await getSession();
  const expired = invite.expiresAt.getTime() <= requestTime();
  const sameEmail = session?.user.email.toLowerCase() === invite.email;

  let body;
  if (invite.acceptedAt) {
    body = (
      <>
        <p className="mt-2 text-neutral-600">Esta invitación ya se usó. Entrá con tu email.</p>
        <LinkButton href="/panel" className="mt-6">Ir a la agenda</LinkButton>
      </>
    );
  } else if (expired) {
    body = <Alert>La invitación venció. Pedile a {invite.business.name} que te mande una nueva.</Alert>;
  } else if (session && sameEmail) {
    body = <LinkButton href="/panel" className="mt-6">Entrar a la agenda</LinkButton>;
  } else if (session) {
    body = (
      <div className="mt-4 space-y-3 text-left">
        <Alert kind="info">
          Entraste como <strong>{session.user.email}</strong>, pero la invitación es para <strong>{invite.email}</strong>. Cerrá sesión y entrá con
          ese email.
        </Alert>
        <LogoutButton />
      </div>
    );
  } else {
    body = (
      <div className="mt-6 text-left">
        <p className="mb-3 text-sm text-neutral-600">Te mandamos un link a tu email para entrar. No hace falta contraseña.</p>
        <LoginForm google={Boolean(process.env.GOOGLE_CLIENT_ID)} defaultEmail={invite.email} />
      </div>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12 text-center">
      <p className="text-4xl">💈</p>
      <h1 className="mt-3 text-2xl font-bold">Hola {invite.staff.name}</h1>
      <p className="mt-2 text-neutral-600">
        <strong>{invite.business.name}</strong> te sumó a su agenda: vas a ver tus turnos, marcar si vinieron y bloquear tus días desde el celular.
      </p>
      {body}
      <p className="mt-10 text-xs text-neutral-400">
        <Link href="/">{BRAND_NAME}</Link>
      </p>
    </main>
  );
}

export default function InvitacionPage(props: PageProps<"/invitacion/[token]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InvitacionContent {...props} />
    </Suspense>
  );
}
