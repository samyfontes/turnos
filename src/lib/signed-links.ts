import { createHmac, timingSafeEqual } from "node:crypto";

/** Token firmado para que el cliente gestione su turno sin cuenta (confirmar / cancelar). */
function secret() {
  const s = process.env.BOOKING_LINK_SECRET;
  if (!s) throw new Error("BOOKING_LINK_SECRET no configurado");
  return s;
}

const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

export function createBookingToken(bookingId: string): string {
  const body = Buffer.from(bookingId).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function verifyBookingToken(token: string): string | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Buffer.from(body, "base64url").toString();
}
