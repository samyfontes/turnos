import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Cliente mínimo de la API de Mercado Pago (sin SDK: son 6 endpoints y así se testea con un fetch falso).
 * Docs: https://www.mercadopago.com.ar/developers/es/reference
 */
const API = "https://api.mercadopago.com";
export const AUTH_URL = "https://auth.mercadopago.com.ar/authorization";

export class MpApiError extends Error {
  constructor(public status: number, public body: unknown, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init: { method?: string; token?: string; body?: unknown; idempotencyKey?: string } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      ...(init.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  if (!res.ok) {
    const msg = (json as { message?: string } | null)?.message ?? res.statusText;
    throw new MpApiError(res.status, json, `Mercado Pago ${init.method ?? "GET"} ${path}: ${res.status} ${msg}`);
  }
  return json as T;
}

// ───────────── OAuth ─────────────

export type OAuthTokens = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  user_id: number;
  live_mode?: boolean;
  public_key?: string;
};

function appCredentials() {
  const client_id = process.env.MP_CLIENT_ID;
  const client_secret = process.env.MP_CLIENT_SECRET;
  if (!client_id || !client_secret) throw new Error("Faltan MP_CLIENT_ID / MP_CLIENT_SECRET");
  return { client_id, client_secret };
}

export function authorizationUrl(state: string, redirectUri: string) {
  const p = new URLSearchParams({
    client_id: appCredentials().client_id,
    response_type: "code",
    platform_id: "mp",
    state,
    redirect_uri: redirectUri,
  });
  return `${AUTH_URL}?${p}`;
}

export const exchangeCode = (code: string, redirectUri: string) =>
  call<OAuthTokens>("/oauth/token", {
    method: "POST",
    body: { ...appCredentials(), grant_type: "authorization_code", code, redirect_uri: redirectUri },
  });

export const refreshTokens = (refreshToken: string) =>
  call<OAuthTokens>("/oauth/token", {
    method: "POST",
    body: { ...appCredentials(), grant_type: "refresh_token", refresh_token: refreshToken },
  });

export const getMe = (token: string) => call<{ id: number; nickname?: string; email?: string }>("/users/me", { token });

// ───────────── Checkout Pro ─────────────

export type PreferenceInput = {
  items: { id?: string; title: string; quantity: number; unit_price: number; currency_id: "ARS" }[];
  payer?: { email?: string; name?: string };
  external_reference: string;
  notification_url?: string;
  back_urls: { success: string; failure: string; pending: string };
  auto_return?: "approved";
  expires?: boolean;
  expiration_date_to?: string;
  payment_methods?: { excluded_payment_types?: { id: string }[]; installments?: number };
  statement_descriptor?: string;
  binary_mode?: boolean;
};

export const createPreference = (token: string, body: PreferenceInput, idempotencyKey: string) =>
  call<{ id: string; init_point: string; sandbox_init_point?: string }>("/checkout/preferences", {
    method: "POST",
    token,
    body,
    idempotencyKey,
  });

export type MpPayment = {
  id: number;
  status: string; // approved | pending | in_process | authorized | rejected | cancelled | refunded | charged_back
  status_detail?: string;
  external_reference?: string | null;
  transaction_amount: number;
  currency_id?: string;
};

export const getPayment = (token: string, id: string) => call<MpPayment>(`/v1/payments/${encodeURIComponent(id)}`, { token });

export const searchPaymentsByReference = (token: string, externalReference: string) =>
  call<{ results: MpPayment[] }>(
    `/v1/payments/search?${new URLSearchParams({ external_reference: externalReference, sort: "date_created", criteria: "desc" })}`,
    { token },
  ).then((r) => r.results ?? []);

export const refundPayment = (token: string, id: string, idempotencyKey: string) =>
  call<{ id: number; status?: string }>(`/v1/payments/${encodeURIComponent(id)}/refunds`, {
    method: "POST",
    token,
    body: {},
    idempotencyKey,
  });

// ───────────── Webhooks ─────────────

/**
 * Valida la firma `x-signature` de un webhook de Mercado Pago.
 * Manifest: `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` firmado con HMAC-SHA256 (hex).
 */
export function verifyWebhookSignature(params: {
  secret: string;
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
}): boolean {
  if (!params.signature) return false;
  const parts = Object.fromEntries(
    params.signature.split(",").map((kv) => {
      const [k, ...v] = kv.split("=");
      return [k.trim(), v.join("=").trim()];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;
  let manifest = "";
  if (params.dataId) manifest += `id:${/^[a-z0-9]+$/i.test(params.dataId) ? params.dataId.toLowerCase() : params.dataId};`;
  if (params.requestId) manifest += `request-id:${params.requestId};`;
  manifest += `ts:${ts};`;
  const expected = Buffer.from(createHmac("sha256", params.secret).update(manifest).digest("hex"));
  const given = Buffer.from(v1);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
