import { cookies } from "next/headers";
import { requireOwner } from "@/lib/tenant";
import { authorizationUrl } from "@/lib/mercadopago/api";
import { createOAuthState, OAUTH_COOKIE, redirectUri } from "@/lib/mercadopago/oauth";

/** Arranca la conexión OAuth: el dueño autoriza a TurnOS a cobrar señas en SU cuenta de Mercado Pago. */
export async function GET() {
  const { business, user } = await requireOwner();
  const { nonce, state } = createOAuthState(business.id, user.id);
  (await cookies()).set(OAUTH_COOKIE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/mp/callback",
    maxAge: 600,
  });
  return Response.redirect(authorizationUrl(state, redirectUri()), 302);
}
