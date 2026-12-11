import "server-only";
import { db } from "../db";
import { decrypt, encrypt } from "../crypto";
import { getMe, refreshTokens, type OAuthTokens } from "./api";

/** Guarda (o reemplaza) la cuenta de Mercado Pago conectada de un negocio. */
export async function saveAccount(businessId: string, tokens: OAuthTokens, now = new Date()) {
  let nickname: string | null = null;
  try {
    nickname = (await getMe(tokens.access_token)).nickname ?? null;
  } catch {
    // el nickname es cosmético
  }
  const data = {
    mpUserId: String(tokens.user_id),
    nickname,
    accessTokenEnc: encrypt(tokens.access_token),
    refreshTokenEnc: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
    expiresAt: tokens.expires_in ? new Date(now.getTime() + tokens.expires_in * 1000) : null,
    liveMode: Boolean(tokens.live_mode),
  };
  return db.mercadoPagoAccount.upsert({ where: { businessId }, create: { businessId, ...data }, update: data });
}

export async function disconnectAccount(businessId: string) {
  await db.mercadoPagoAccount.deleteMany({ where: { businessId } });
}

const REFRESH_MARGIN_MS = 7 * 24 * 3_600_000;

/** Access token vigente del negocio (lo renueva si vence en menos de 7 días). null = no conectado. */
export async function sellerAccessToken(businessId: string, now = new Date()): Promise<string | null> {
  const acc = await db.mercadoPagoAccount.findUnique({ where: { businessId } });
  if (!acc) return null;
  const needsRefresh = acc.expiresAt && acc.refreshTokenEnc && acc.expiresAt.getTime() - now.getTime() < REFRESH_MARGIN_MS;
  if (!needsRefresh) return decrypt(acc.accessTokenEnc);
  try {
    const t = await refreshTokens(decrypt(acc.refreshTokenEnc!));
    await db.mercadoPagoAccount.update({
      where: { id: acc.id },
      data: {
        accessTokenEnc: encrypt(t.access_token),
        refreshTokenEnc: t.refresh_token ? encrypt(t.refresh_token) : acc.refreshTokenEnc,
        expiresAt: t.expires_in ? new Date(now.getTime() + t.expires_in * 1000) : null,
      },
    });
    return t.access_token;
  } catch (err) {
    // Si todavía no venció, seguimos con el actual; el próximo uso reintenta.
    if (acc.expiresAt!.getTime() > now.getTime()) return decrypt(acc.accessTokenEnc);
    throw err;
  }
}
