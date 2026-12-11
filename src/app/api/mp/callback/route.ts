import { cookies } from "next/headers";
import { requireOwner } from "@/lib/tenant";
import { exchangeCode } from "@/lib/mercadopago/api";
import { saveAccount } from "@/lib/mercadopago/accounts";
import { OAUTH_COOKIE, readOAuthState, redirectUri } from "@/lib/mercadopago/oauth";
import { appUrl } from "@/lib/bookings";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (r: string) => Response.redirect(`${appUrl()}/panel/ajustes?mp=${r}`, 303);
  const jar = await cookies();
  const nonce = jar.get(OAUTH_COOKIE)?.value;
  jar.delete({ name: OAUTH_COOKIE, path: "/api/mp/callback" });

  if (url.searchParams.get("error")) return back("cancelado");
  const code = url.searchParams.get("code");
  const state = readOAuthState(url.searchParams.get("state") ?? "", nonce);
  if (!code || !state) return back("error");

  const { business, user } = await requireOwner();
  if (state.b !== business.id || state.u !== user.id) return back("error");

  try {
    await saveAccount(business.id, await exchangeCode(code, redirectUri()));
  } catch (err) {
    console.error("[mp] oauth callback", err);
    return back("error");
  }
  return back("ok");
}
