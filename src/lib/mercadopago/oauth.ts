import "server-only";
import { randomBytes } from "node:crypto";
import { signPayload, verifyPayload } from "../crypto";
import { appUrl } from "../bookings";

export const OAUTH_COOKIE = "mp_oauth_nonce";
export const redirectUri = () => `${appUrl()}/api/mp/callback`;

function secret() {
  const s = process.env.BETTER_AUTH_SECRET;
  if (!s) throw new Error("BETTER_AUTH_SECRET no configurado");
  return `mp-oauth:${s}`;
}

type State = { b: string; u: string; n: string };

/** state firmado (negocio + usuario + nonce, 10 min). El nonce va también en cookie: ata el callback a este navegador. */
export function createOAuthState(businessId: string, userId: string) {
  const nonce = randomBytes(16).toString("base64url");
  return { nonce, state: signPayload({ b: businessId, u: userId, n: nonce }, secret(), 600) };
}

export function readOAuthState(state: string, nonceCookie: string | undefined): State | null {
  const s = verifyPayload<State>(state, secret());
  if (!s || !nonceCookie || s.n !== nonceCookie) return null;
  return s;
}
