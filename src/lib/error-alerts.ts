import "server-only";
import { createHash } from "node:crypto";
import { consume } from "./rate-limit";
import { sendEmailNow } from "./notifications/channels/email";
import { BRAND_NAME } from "./brand";

export type ServerErrorReport = {
  message: string;
  stack?: string;
  digest?: string;
  method: string;
  /** Patrón de la ruta (/t/[token]), NO la URL real: no queremos tokens ni datos en el email */
  routePath: string;
  routeType: string;
};

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

/**
 * Avisa por email a los admins cuando algo falla en el servidor.
 * Topes: el mismo error (mensaje + ruta) como mucho 1 vez por hora, y 10 emails por hora en total.
 * Nunca tira: si el aviso falla, solo queda en el log.
 */
export async function alertServerError(r: ServerErrorReport) {
  console.error(`[error] ${r.method} ${r.routePath} (${r.routeType}): ${r.message}${r.digest ? ` [digest ${r.digest}]` : ""}`);
  const enabled = process.env.NODE_ENV === "production" || process.env.ERROR_ALERTS_FORCE === "1";
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);
  if (!enabled || admins.length === 0) return;
  try {
    const fingerprint = createHash("sha256").update(`${r.routePath}|${r.message}`).digest("hex").slice(0, 16);
    if (!(await consume(`erralert:${fingerprint}`, { window: 3600, max: 1 })).allowed) return;
    if (!(await consume("erralert:all", { window: 3600, max: 10 })).allowed) return;
    const subject = `⚠️ ${BRAND_NAME}: error en ${r.routePath}`;
    const stack = (r.stack ?? "").split("\n").slice(0, 12).join("\n");
    const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif">
<h2 style="margin:0 0 8px">Error en el servidor</h2>
<p><b>${esc(r.method)} ${esc(r.routePath)}</b> (${esc(r.routeType)})</p>
<p style="background:#fee2e2;padding:10px;border-radius:6px">${esc(r.message)}</p>
${r.digest ? `<p>digest: <code>${esc(r.digest)}</code></p>` : ""}
<pre style="background:#f5f5f5;padding:10px;border-radius:6px;font-size:12px;white-space:pre-wrap">${esc(stack)}</pre>
<p style="color:#888;font-size:12px">Si se repite, no te llega de nuevo hasta dentro de una hora. Detalle completo en los logs.</p></div>`;
    const text = `Error en ${r.method} ${r.routePath} (${r.routeType}): ${r.message}\n\n${stack}`;
    for (const to of admins) await sendEmailNow({ to, subject, html, text });
  } catch (err) {
    console.error("[error-alerts] no se pudo avisar:", err);
  }
}
