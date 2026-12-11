import { Resend } from "resend";
import { emailTemplates, type RenderedEmail } from "../templates";
import type { ChannelAdapter } from "./types";
import { BRAND_NAME } from "../../brand";

let client: Resend | null = null;
const resend = () => (client ??= new Resend(process.env.RESEND_API_KEY));

/** Envío inmediato (login). Sin RESEND_API_KEY, loguea en consola (desarrollo). */
export async function sendEmailNow({ to, subject, html, text }: { to: string } & RenderedEmail) {
  if (!process.env.RESEND_API_KEY) {
    console.info(`\n📧 [email simulado] para: ${to}\n   asunto: ${subject}\n   ${text}\n`);
    return { providerMessageId: "dev" };
  }
  const { data, error } = await resend().emails.send({
    from: process.env.EMAIL_FROM ?? `${BRAND_NAME} <onboarding@resend.dev>`,
    to,
    subject,
    html,
    text,
  });
  if (error) throw new Error(`Resend: ${error.name} ${error.message}`);
  return { providerMessageId: data?.id };
}

export const emailAdapter: ChannelAdapter = {
  async send(to, template, payload) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rendered = (emailTemplates[template] as (p: any) => RenderedEmail)(payload);
    return sendEmailNow({ to, ...rendered });
  },
};
