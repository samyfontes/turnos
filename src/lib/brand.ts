/** Nombre de la marca: el único lugar a cambiar cuando se defina el nombre definitivo. */
export const BRAND_NAME = "TurnOS";
export const BRAND_TAGLINE = "Turnos online para barberías y estéticas";

/** Contacto legal / soporte (páginas de términos y privacidad). Se define por entorno. */
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL ?? "";
export const LEGAL_UPDATED_AT = "11 de diciembre de 2026";

/** Datos para que los negocios te paguen (aparecen en las liquidaciones). Se definen por entorno. */
export const billingPaymentInfo = () => ({
  alias: process.env.BILLING_ALIAS ?? "",
  cbu: process.env.BILLING_CBU ?? "",
  holder: process.env.BILLING_HOLDER ?? "",
  paymentLink: process.env.BILLING_PAYMENT_LINK ?? "",
});
