import { ImageResponse } from "next/og";
import { BrandMark } from "./brand-mark";

export const contentType = "image/png";

/** /icon/32 (pestaña), /icon/192 y /icon/512 (instalar en el celular; los usa el manifest). */
export function generateImageMetadata() {
  return [32, 192, 512].map((s) => ({ id: String(s), size: { width: s, height: s }, contentType }));
}

export default async function Icon({ id }: { id: Promise<string | number> }) {
  const s = Number(await id);
  // En la pestaña va redondeado; los de instalar van cuadrados (Android aplica su propia máscara)
  return new ImageResponse(<BrandMark size={s} rounded={s === 32} />, { width: s, height: s });
}
