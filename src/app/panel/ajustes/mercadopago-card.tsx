import Link from "next/link";
import { Alert, Card } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { connectTestMp, disconnectMp } from "./mp-actions";

const messages: Record<string, { kind: "ok" | "error" | "info"; text: string }> = {
  ok: { kind: "ok", text: "¡Listo! Tu cuenta de Mercado Pago quedó conectada." },
  cancelado: { kind: "info", text: "Cancelaste la conexión con Mercado Pago." },
  error: { kind: "error", text: "No pudimos conectar Mercado Pago. Probá de nuevo." },
};

export function MercadoPagoCard(props: {
  account: { nickname: string | null; mpUserId: string; liveMode: boolean } | null;
  servicesWithDeposit: number;
  result?: string;
  canUseTestAccount: boolean;
}) {
  const msg = props.result ? messages[props.result] : undefined;
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="font-semibold">Señas con Mercado Pago</h2>
        <p className="text-sm text-neutral-500">
          Cobrá una seña al reservar: menos faltas, y si alguien no viene, la seña queda para vos. La plata va directo a tu cuenta.
        </p>
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {props.account ? (
        <>
          <p className="text-sm">
            ✅ Conectado{props.account.nickname ? <> como <strong>{props.account.nickname}</strong></> : null}
            {!props.account.liveMode && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">modo prueba</span>}
          </p>
          {props.servicesWithDeposit === 0 && (
            <p className="text-sm text-neutral-500">Ahora poné el monto de la seña en cada servicio, en <Link className="underline" href="/panel/servicios">Servicios</Link>.</p>
          )}
          <form action={disconnectMp}>
            <SubmitButton variant="ghost" pendingText="Desconectando…">Desconectar</SubmitButton>
          </form>
        </>
      ) : (
        <>
          {props.servicesWithDeposit > 0 && (
            <Alert kind="info">Tenés servicios con seña, pero hasta que conectes Mercado Pago se reservan sin seña.</Alert>
          )}
          {/* <a> a propósito: es un route handler que redirige a Mercado Pago; <Link> lo prefetchearía */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/api/mp/connect" className="inline-flex w-full items-center justify-center rounded-xl bg-sky-500 px-4 py-3 font-semibold text-white hover:bg-sky-600">
            Conectar Mercado Pago
          </a>
          {props.canUseTestAccount && (
            <form action={connectTestMp}>
              <SubmitButton variant="secondary" className="w-full" pendingText="Conectando…">Usar cuenta de prueba (solo local)</SubmitButton>
            </form>
          )}
        </>
      )}
    </Card>
  );
}
