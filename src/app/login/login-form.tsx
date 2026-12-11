"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Alert, Button } from "@/components/ui";

export function LoginForm({ google, defaultEmail = "" }: { google: boolean; defaultEmail?: string }) {
  const [email, setEmail] = useState(defaultEmail);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error" | "limited">("idle");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await authClient.signIn.magicLink({ email, callbackURL: "/panel" });
    setState(!error ? "sent" : error.status === 429 ? "limited" : "error");
  }

  if (state === "sent")
    return (
      <Alert kind="ok">
        Listo. Revisá <strong>{email}</strong> y tocá el link para entrar (vence en 15 minutos).
      </Alert>
    );

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="space-y-3">
        <label className="block">
          <span className="label">Email</span>
          <input
            className="field"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="vos@tubarberia.com"
          />
        </label>
        {state === "error" && <Alert>No pudimos mandar el link. Probá de nuevo.</Alert>}
        {state === "limited" && <Alert>Pediste muchos links seguidos. Esperá unos minutos y probá de nuevo.</Alert>}
        <Button type="submit" className="w-full" disabled={state === "sending"}>
          {state === "sending" ? "Enviando…" : "Mandame el link"}
        </Button>
      </form>
      {google && (
        <>
          <div className="text-center text-xs text-neutral-400">o</div>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: "/panel" })}
          >
            Seguir con Google
          </Button>
        </>
      )}
    </div>
  );
}
