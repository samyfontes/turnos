import type { NotificationChannel } from "@/generated/prisma/enums";
import { emailAdapter } from "./email";
import { whatsappAdapter } from "./whatsapp";
import type { ChannelAdapter } from "./types";

export const channels: Record<NotificationChannel, ChannelAdapter> = {
  EMAIL: emailAdapter,
  WHATSAPP: whatsappAdapter,
};
