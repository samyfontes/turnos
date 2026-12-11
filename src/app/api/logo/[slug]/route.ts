import { db } from "@/lib/db";

/** Logo del negocio. La URL lleva ?v=<logoUpdatedAt>, así que se puede cachear para siempre. */
export async function GET(_: Request, ctx: RouteContext<"/api/logo/[slug]">) {
  const { slug } = await ctx.params;
  const logo = await db.businessLogo.findFirst({ where: { business: { slug } }, select: { data: true, mime: true } });
  if (!logo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(logo.data), {
    headers: {
      "Content-Type": logo.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
