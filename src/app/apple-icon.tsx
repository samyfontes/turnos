import { ImageResponse } from "next/og";
import { BrandMark } from "./brand-mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Ícono al "Agregar a pantalla de inicio" en iPhone (iOS le pone las esquinas). */
export default function AppleIcon() {
  return new ImageResponse(<BrandMark size={180} rounded={false} />, size);
}
