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

/** Token con alcance (statement, unsub…): el prefijo impide usar un token de un tipo como si fuera de otro. */
function createScopedToken(scope: string, id: string) {
  return createBookingToken(`${scope}:${id}`);
}

function verifyScopedToken(scope: string, token: string): string | null {
  const v = verifyBookingToken(token);
  return v?.startsWith(`${scope}:`) ? v.slice(scope.length + 1) : null;
}

/** Link privado a una liquidación (sin cuenta). */
export const createStatementToken = (statementId: string) => createScopedToken("statement", statementId);
export const verifyStatementToken = (token: string) => verifyScopedToken("statement", token);

/** Link "No quiero recibir recordatorios" de un cliente (por negocio: el cliente es de un negocio). */
export const createUnsubscribeToken = (customerId: string) => createScopedToken("unsub", customerId);
export const verifyUnsubscribeToken = (token: string) => verifyScopedToken("unsub", token);

/** Link de invitación de un barbero al equipo. */
export const createInviteToken = (inviteId: string) => createScopedToken("invite", inviteId);
export const verifyInviteToken = (token: string) => verifyScopedToken("invite", token);
