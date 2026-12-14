"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Alert, Button, Field } from "@/components/ui";

// Todo el login pasa dentro de la app: en iOS, la app agregada al inicio no comparte sesión con Safari,
// así que nada depende de tocar un link del mail (los códigos se escriben acá).
export type Mode = "password" | "signup" | "code" | "reset";
type Social = { google: boolean; facebook: boolean };

const AFTER_LOGIN = "/panel";

function message(err: { code?: string; status?: number } | null | undefined, mode: Mode): string {
  if (!err) return "";
  if (err.status === 429) return "Demasiados intentos seguidos. Esperá unos minutos y probá de nuevo.";
  switch (err.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Email o contraseña incorrectos. Si antes entrabas con un link por mail, todavía no tenés contraseña: creala con «Olvidé mi contraseña».";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "Ya hay una cuenta con ese email. Entrá con tu contraseña o con un código por mail.";
    case "PASSWORD_TOO_SHORT":
      return "La contraseña tiene que tener al menos 8 caracteres.";
    case "INVALID_OTP":
      return "El código no es correcto. Revisalo y probá de nuevo.";
    case "OTP_EXPIRED":
      return "El código venció. Pedí uno nuevo.";
    case "TOO_MANY_ATTEMPTS":
      return "Probaste muchas veces con ese código. Pedí uno nuevo.";
    case "USER_NOT_FOUND":
      return "No hay ninguna cuenta con ese email.";
    case "EMAIL_NOT_VERIFIED":
      return "";
  }
  return mode === "code" || mode === "reset" ? "No pudimos mandar el código. Probá de nuevo." : "Algo falló. Probá de nuevo.";
}

export function LoginForm({
  social,
  defaultEmail = "",
  initialMode = "password",
}: {
  social: Social;
  defaultEmail?: string;
  initialMode?: Mode;
}) {
  const router = useRouter();
  const goIn = () => {
    router.replace(AFTER_LOGIN);
    router.refresh(); // que el server vuelva a leer la sesión recién creada
  };
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function switchTo(m: Mode) {
    setMode(m);
    setError("");
    setCode("");
    setPassword("");
    setCodeSent(false);
  }

  async function run(fn: () => Promise<{ error: { code?: string; status?: number } | null }>, onOk: () => void) {
    setBusy(true);
    setError("");
    const { error } = await fn();
    setBusy(false);
    if (error?.code === "EMAIL_NOT_VERIFIED") {
      // Creó la cuenta pero no confirmó el email: ya le mandamos un código nuevo (sendOnSignIn)
      setMode("signup");
      setCodeSent(true);
      return;
    }
    if (error) setError(message(error, mode));
    else onOk();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "password") return run(() => authClient.signIn.email({ email, password }), goIn);
    if (mode === "signup") {
      // 1) crear la cuenta (le llega un código) → 2) confirmar el email con el código, y entra solo
      if (!codeSent) return run(() => authClient.signUp.email({ email, password, name: "" }), () => setCodeSent(true));
      return run(() => authClient.emailOtp.verifyEmail({ email, otp: code }), goIn);
    }
    if (!codeSent) {
      // Pedir el código (para entrar o para crear/cambiar la contraseña)
      return run(
        () =>
          mode === "code"
            ? authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" })
            : authClient.emailOtp.requestPasswordReset({ email }),
        () => setCodeSent(true),
      );
    }
    if (mode === "code") return run(() => authClient.signIn.emailOtp({ email, otp: code }), goIn);
    // reset: cambiar la contraseña y entrar
    return run(
      async () => {
        const r = await authClient.emailOtp.resetPassword({ email, otp: code, password });
        return r.error ? r : authClient.signIn.email({ email, password });
      },
      goIn,
    );
  }

  const titles: Record<Mode, string> = {
    password: "Entrar",
    signup: codeSent ? "Confirmar y entrar" : "Crear cuenta",
    code: codeSent ? "Entrar" : "Mandame el código",
    reset: codeSent ? "Guardar y entrar" : "Mandame el código",
  };

  return (
    <div className="space-y-4">
      {mode === "signup" && !codeSent && (
        <p className="text-sm text-neutral-600">Creá tu cuenta con tu email y una contraseña. Te mandamos un código para confirmar el email.</p>
      )}
      {mode === "code" && !codeSent && (
        <p className="text-sm text-neutral-600">Te mandamos un código de 6 dígitos por mail para entrar sin contraseña.</p>
      )}
      {mode === "reset" && !codeSent && (
        <p className="text-sm text-neutral-600">
          Te mandamos un código por mail para crear una contraseña nueva. Sirve también si nunca tuviste una.
        </p>
      )}
      {codeSent && (
        <Alert kind="ok">
          {mode === "signup" ? "Para confirmar tu email, te" : "Te"} mandamos un código a <strong>{email}</strong>. Escribilo acá abajo
          (vence en 10 minutos).
          {mode === "signup" && " Si ya tenías cuenta con ese email, no te va a llegar: entrá con tu contraseña."}
        </Alert>
      )}

      <form onSubmit={onSubmit} className="space-y-3">
        <Field
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="vos@tubarberia.com"
          readOnly={codeSent}
        />
        {codeSent && (
          <Field
            label="Código"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="123456"
          />
        )}
        {(mode === "password" || (mode === "signup" && !codeSent) || (mode === "reset" && codeSent)) && (
          <Field
            label={mode === "reset" ? "Contraseña nueva" : "Contraseña"}
            type="password"
            required
            minLength={8}
            autoComplete={mode === "password" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint={mode === "password" ? undefined : "Al menos 8 caracteres."}
          />
        )}
        {error && <Alert>{error}</Alert>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Un momento…" : titles[mode]}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-2 text-sm">
        {mode === "password" && (
          <>
            <button type="button" className="text-neutral-600 underline" onClick={() => switchTo("reset")}>
              Olvidé mi contraseña
            </button>
            <button type="button" className="text-neutral-600 underline" onClick={() => switchTo("code")}>
              Entrar con un código por mail
            </button>
            <p className="text-neutral-500">
              ¿No tenés cuenta?{" "}
              <button type="button" className="font-semibold text-neutral-900 underline" onClick={() => switchTo("signup")}>
                Creala gratis
              </button>
            </p>
          </>
        )}
        {mode !== "password" && (
          <button type="button" className="text-neutral-600 underline" onClick={() => switchTo("password")}>
            {mode === "signup" ? "Ya tengo cuenta" : "Volver a entrar con contraseña"}
          </button>
        )}
        {codeSent && mode !== "signup" && (
          <button type="button" className="text-neutral-600 underline" onClick={() => setCodeSent(false)} disabled={busy}>
            No me llegó: pedir otro código
          </button>
        )}
        {codeSent && mode === "signup" && (
          <button
            type="button"
            className="text-neutral-600 underline"
            disabled={busy}
            onClick={() => run(() => authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" }), () => setError(""))}
          >
            No me llegó: mandar otro código
          </button>
        )}
      </div>

      {(social.google || social.facebook) && (mode === "password" || (mode === "signup" && !codeSent)) && (
        <>
          <div className="text-center text-xs text-neutral-400">o</div>
          {social.google && (
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => authClient.signIn.social({ provider: "google", callbackURL: AFTER_LOGIN })}
            >
              Seguir con Google
            </Button>
          )}
          {social.facebook && (
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => authClient.signIn.social({ provider: "facebook", callbackURL: AFTER_LOGIN })}
            >
              Seguir con Facebook
            </Button>
          )}
        </>
      )}
    </div>
  );
}
