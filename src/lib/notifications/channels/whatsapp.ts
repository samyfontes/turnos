import type { ChannelAdapter } from "./types";

/**
 * V2: WhatsApp Business (Cloud API).
 * Para activarlo: implementar `send` mapeando `template` → plantilla aprobada en Meta
 * y `payload` → parámetros, y registrar el canal en `channels/index.ts`. Nada más cambia.
 */
export const whatsappAdapter: ChannelAdapter = {
  async send() {
    throw new Error("Canal WhatsApp no implementado (V2)");
  },
};
