import { formatDateTime } from "../time";
import { BRAND_NAME } from "../brand";

/**
 * Plantillas por nombre. El mismo nombre se usará como plantilla de WhatsApp en V2
 * (Meta exige plantillas aprobadas con parámetros), por eso el payload es plano y autocontenido.
 */
export type BookingPayload = {
  businessName: string;
  businessPhone?: string | null;
  businessAddress?: string | null;
  customerName: string;
  serviceName: string;
  staffName: string;
  startsAt: string; // ISO
  timezone: string;
  priceArs: number;
  /** Seña ya pagada (solo si hubo) */
  depositArs?: number;
  manageUrl?: string;
  panelUrl?: string;
  /** "No quiero recibir recordatorios" (solo en recordatorios) */
  unsubscribeUrl?: string;
};

export type TemplatePayloads = {
  booking_confirmed: BookingPayload;
  booking_reminder: BookingPayload;
  booking_cancelled: BookingPayload;
  booking_rescheduled: BookingPayload & { previousStartsAt: string };
  owner_new_booking: BookingPayload;
  owner_booking_cancelled: BookingPayload;
  deposit_refunded: BookingPayload & { refundArs: number; reason: "slot_lost" | "cancelled" };
};
export type TemplateName = keyof TemplatePayloads;

export type RenderedEmail = { subject: string; html: string; text: string };

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function layout(
  title: string,
  lines: string[],
  cta?: { label: string; url: string },
  secondary?: { label: string; url: string },
  unsubscribeUrl?: string,
) {
  const body = lines.map((l) => `<p style="margin:0 0 12px">${l}</p>`).join("");
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="background:#111;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(cta.label)}</a></p>`
    : "";
  const second = secondary
    ? `<p style="margin:0 0 12px"><a href="${esc(secondary.url)}" style="color:#555">${esc(secondary.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f6f6;padding:24px;color:#111">
<div style="max-width:480px;margin:auto;background:#fff;border-radius:12px;padding:28px">
<h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>${body}${button}${second}
<p style="margin-top:28px;font-size:12px;color:#888">Enviado por ${BRAND_NAME}${
    unsubscribeUrl ? ` · <a href="${esc(unsubscribeUrl)}" style="color:#888">No quiero recibir recordatorios</a>` : ""
  }</p></div></body></html>`;
}

const when = (p: BookingPayload) => formatDateTime(new Date(p.startsAt), p.timezone);
const ars = (n: number) => `$${n.toLocaleString("es-AR")}`;

function detail(p: BookingPayload) {
  return [
    `<strong>${esc(p.serviceName)}</strong> con ${esc(p.staffName)}`,
    `📅 ${esc(when(p))}`,
    ...(p.businessAddress ? [`📍 ${esc(p.businessAddress)}`] : []),
    p.depositArs ? `💲 ${ars(p.priceArs)} — seña pagada ${ars(p.depositArs)}, resto ${ars(Math.max(p.priceArs - p.depositArs, 0))}` : `💲 ${ars(p.priceArs)}`,
  ];
}

export const emailTemplates: { [K in TemplateName]: (p: TemplatePayloads[K]) => RenderedEmail } = {
  booking_confirmed: (p) => ({
    subject: `Turno confirmado en ${p.businessName} — ${when(p)}`,
    html: layout(
      `¡Listo, ${p.customerName}! Tu turno está confirmado`,
      [`En <strong>${esc(p.businessName)}</strong>:`, ...detail(p), "Si no podés venir, cancelalo así se lo damos a otra persona."],
      p.manageUrl ? { label: "Ver o cancelar mi turno", url: p.manageUrl } : undefined,
    ),
    text: `Turno confirmado en ${p.businessName}: ${p.serviceName} con ${p.staffName}, ${when(p)}.${p.manageUrl ? ` Ver o cancelar: ${p.manageUrl}` : ""}`,
  }),
  booking_reminder: (p) => ({
    subject: `Recordatorio: tu turno en ${p.businessName} es ${when(p)}`,
    html: layout(
      `${p.customerName}, te esperamos`,
      [`Te recordamos tu turno en <strong>${esc(p.businessName)}</strong>:`, ...detail(p), "¿Venís? Confirmalo con un toque. Si no podés, cancelalo y liberamos el horario."],
      p.manageUrl ? { label: "Sí, voy", url: `${p.manageUrl}?accion=confirmar` } : undefined,
      p.manageUrl ? { label: "No puedo ir, cancelar", url: `${p.manageUrl}?accion=cancelar` } : undefined,
      p.unsubscribeUrl,
    ),
    text: `Recordatorio: ${p.serviceName} en ${p.businessName}, ${when(p)}.${p.manageUrl ? ` Confirmar o cancelar: ${p.manageUrl}` : ""}${
      p.unsubscribeUrl ? `\n\nNo quiero recibir recordatorios: ${p.unsubscribeUrl}` : ""
    }`,
  }),
  booking_cancelled: (p) => ({
    subject: `Turno cancelado en ${p.businessName}`,
    html: layout(`Tu turno fue cancelado`, [`${esc(p.serviceName)} — ${esc(when(p))} en ${esc(p.businessName)}.`, "Podés sacar otro cuando quieras."]),
    text: `Tu turno de ${p.serviceName} (${when(p)}) en ${p.businessName} fue cancelado.`,
  }),
  booking_rescheduled: (p) => ({
    subject: `Cambiamos tu turno en ${p.businessName} — ${when(p)}`,
    html: layout(
      `${p.customerName}, tu turno cambió de horario`,
      [
        `<span style="color:#888;text-decoration:line-through">${esc(formatDateTime(new Date(p.previousStartsAt), p.timezone))}</span>`,
        `Ahora es en <strong>${esc(p.businessName)}</strong>:`,
        ...detail(p),
        "Si el nuevo horario no te sirve, cancelalo o escribile al negocio.",
      ],
      p.manageUrl ? { label: "Ver o cancelar mi turno", url: p.manageUrl } : undefined,
    ),
    text: `Tu turno en ${p.businessName} cambió: ahora es ${p.serviceName} con ${p.staffName}, ${when(p)}.${p.manageUrl ? ` Ver o cancelar: ${p.manageUrl}` : ""}`,
  }),
  owner_new_booking: (p) => ({
    subject: `Nuevo turno: ${p.customerName} — ${when(p)}`,
    html: layout(`Nuevo turno reservado`, [`<strong>${esc(p.customerName)}</strong>`, ...detail(p)], p.panelUrl ? { label: "Ver agenda", url: p.panelUrl } : undefined),
    text: `Nuevo turno: ${p.customerName}, ${p.serviceName} con ${p.staffName}, ${when(p)}.`,
  }),
  owner_booking_cancelled: (p) => ({
    subject: `Cancelado: ${p.customerName} — ${when(p)}`,
    html: layout(`Un cliente canceló`, [`<strong>${esc(p.customerName)}</strong> canceló ${esc(p.serviceName)} con ${esc(p.staffName)} (${esc(when(p))}).`, "El horario volvió a quedar libre en tu página."], p.panelUrl ? { label: "Ver agenda", url: p.panelUrl } : undefined),
    text: `${p.customerName} canceló ${p.serviceName} (${when(p)}). El horario quedó libre.`,
  }),
  deposit_refunded: (p) => ({
    subject: `Te devolvimos la seña de ${p.businessName}`,
    html: layout(
      `Te devolvimos la seña`,
      [
        p.reason === "slot_lost"
          ? `El pago de la seña llegó después de que venciera la reserva y el horario (${esc(when(p))}) ya lo tomó otra persona.`
          : `Tu turno de ${esc(p.serviceName)} (${esc(when(p))}) en ${esc(p.businessName)} se canceló.`,
        `Mercado Pago te devuelve ${ars(p.refundArs)} al mismo medio de pago. Puede tardar unos días en verse.`,
      ],
    ),
    text: `Te devolvimos la seña de ${ars(p.refundArs)} de ${p.businessName} (${p.serviceName}, ${when(p)}).`,
  }),
};

export function staffInviteEmail({ businessName, staffName, url }: { businessName: string; staffName: string; url: string }): RenderedEmail {
  return {
    subject: `${businessName} te sumó a su agenda en ${BRAND_NAME}`,
    html: layout(
      `Hola ${esc(staffName)}`,
      [
        `<strong>${esc(businessName)}</strong> te dio acceso a su agenda de turnos.`,
        "Vas a poder ver tus turnos, marcar si vinieron, cargar turnos y bloquear tus horarios, desde el celular.",
        "La invitación vence en 7 días.",
      ],
      { label: "Entrar", url },
    ),
    text: `${businessName} te dio acceso a su agenda en ${BRAND_NAME}. Entrá acá: ${url} (vence en 7 días)`,
  };
}

export function loginCodeEmail({ code, purpose }: { code: string; purpose: "login" | "password" | "verify" }): RenderedEmail {
  const what =
    purpose === "password" ? "crear tu nueva contraseña" : purpose === "verify" ? "confirmar tu email" : `entrar a ${BRAND_NAME}`;
  const big = `<span style="display:inline-block;font-size:32px;font-weight:700;letter-spacing:8px;padding:12px 16px;background:#f2f2f2;border-radius:8px">${esc(code)}</span>`;
  return {
    subject: `${code} es tu código de ${BRAND_NAME}`,
    html: layout(`Tu código para ${what}`, [
      "Escribilo en la app:",
      big,
      "Vence en 10 minutos. Si no lo pediste vos, ignorá este mail.",
    ]),
    text: `Tu código para ${what}: ${code} (vence en 10 minutos). Si no lo pediste vos, ignorá este mail.`,
  };
}

/**
 * Recordatorio que el barbero manda a mano por WhatsApp (botón en la agenda) hasta que exista el envío
 * automático (V2). Mismo contenido que booking_reminder: en V2 pasa a ser la plantilla aprobada por Meta.
 */
export function whatsappReminderText(p: Pick<BookingPayload, "customerName" | "businessName" | "serviceName" | "staffName" | "startsAt" | "timezone" | "manageUrl">) {
  const first = p.customerName.trim().split(/\s+/)[0];
  return [
    `Hola ${first}! 👋 Te recordamos tu turno en ${p.businessName}: ${p.serviceName} con ${p.staffName}, ${when(p as BookingPayload)}.`,
    p.manageUrl ? `¿Venís? Confirmá o cancelá acá: ${p.manageUrl}` : "¿Venís? Respondenos por acá 🙌",
  ].join("\n\n");
}
