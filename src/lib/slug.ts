export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Rutas propias de la app que no pueden ser slug de un negocio */
export const RESERVED_SLUGS = new Set([
  "api", "login", "panel", "onboarding", "t", "admin", "app", "precios", "ayuda",
  "terminos", "privacidad", "liquidacion", "baja", "invitacion", "_next", "favicon.ico", "robots.txt", "sitemap.xml",
]);
