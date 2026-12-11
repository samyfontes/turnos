import type { TemplateName, TemplatePayloads } from "../templates";

export type SendResult = { providerMessageId?: string };

/** Un canal sabe entregar una plantilla con su payload a un destinatario. */
export interface ChannelAdapter {
  send<K extends TemplateName>(to: string, template: K, payload: TemplatePayloads[K]): Promise<SendResult>;
}

/** Error que no vale la pena reintentar (destinatario inválido, plantilla rechazada…). */
export class PermanentSendError extends Error {}
