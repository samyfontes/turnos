/**
 * Normaliza teléfonos argentinos a E.164 de celular: +549 + característica (sin 0) + número (sin 15).
 * Acepta "0261 15 512-3456", "261 5123456", "+54 9 261 512 3456", "5123456" (asume 261), etc.
 * Devuelve null si no puede interpretarlo.
 */
export function normalizeArPhone(raw: string, defaultArea = "261"): string | null {
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);

  let rest: string;
  if (digits.startsWith("54")) {
    rest = digits.slice(2);
    if (rest.startsWith("9")) rest = rest.slice(1);
  } else {
    rest = digits;
  }
  if (rest.startsWith("0")) rest = rest.slice(1);

  // Número local sin característica (7 dígitos, o 9 con el 15 adelante)
  if (rest.length === 9 && rest.startsWith("15")) rest = defaultArea + rest.slice(2);
  else if (rest.length === 7) rest = defaultArea + rest;

  // Característica (2–4 dígitos) + "15" + número: sacar el 15
  if (rest.length === 12) {
    for (const areaLen of [2, 3, 4]) {
      if (rest.slice(areaLen, areaLen + 2) === "15") {
        rest = rest.slice(0, areaLen) + rest.slice(areaLen + 2);
        break;
      }
    }
  }

  if (rest.length !== 10 || rest.startsWith("0")) return null;
  return `+549${rest}`;
}

/** Link de WhatsApp para escribirle a un número E.164 */
export function whatsappLink(e164: string, text?: string) {
  const n = e164.replace(/\D/g, "");
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
