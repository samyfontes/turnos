import type { Instrumentation } from "next";

/** Errores del servidor (páginas, route handlers, server actions) → log + email a los admins. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { alertServerError } = await import("./lib/error-alerts");
  const e = err as { message?: string; stack?: string; digest?: string };
  await alertServerError({
    message: e?.message ?? String(err),
    stack: e?.stack,
    digest: e?.digest,
    method: request.method,
    routePath: context.routePath,
    routeType: context.routeType,
  });
};
