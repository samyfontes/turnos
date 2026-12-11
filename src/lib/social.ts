/** "@barberia", "instagram.com/barberia/", "https://www.instagram.com/barberia?igsh=..." → "barberia". null si no es válido. */
export function normalizeInstagram(raw: string): string | null {
  let v = raw.trim();
  const m = v.match(/instagram\.com\/([^/?#\s]+)/i);
  if (m) v = m[1];
  v = v.replace(/^@/, "").replace(/\/$/, "").toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(v) ? v : null;
}

export const instagramUrl = (handle: string) => `https://instagram.com/${handle}`;
export const mapsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export const logoUrl = (slug: string, version: Date | null) => (version ? `/api/logo/${slug}?v=${version.getTime()}` : null);
