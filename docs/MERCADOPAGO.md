# Señas con Mercado Pago

Cada barbería conecta **su** cuenta de Mercado Pago por OAuth; la seña se cobra en su cuenta
(TurnOS nunca toca la plata). Código: `src/lib/mercadopago/`.

## Cómo funciona
1. Reserva pública de un servicio con `depositArs > 0` (y negocio con MP conectado) → turno `HOLD` por 15 min, sin avisos.
2. `startDepositCheckout` crea la preferencia de Checkout Pro con el token del negocio
   (`external_reference` = id del turno, vence con el HOLD, sin efectivo, `binary_mode`).
3. Nos enteramos del pago por **tres vías idempotentes** que siempre re-consultan la API:
   webhook (`/api/mp/webhook?b=<negocio>`), vuelta del cliente (`/api/mp/return`) y el cron (`reconcileHeldDeposits`).
4. Aprobado → `CONFIRMED` + emails. Pagó tarde: si el horario sigue libre se recupera; si no, se devuelve.
5. Devoluciones (`processRefunds`): se marcan en la DB y se llaman a la API fuera de la transacción; el cron reintenta.

## Configuración de la app (developers.mercadopago.com.ar → Tus integraciones)
- **Client ID / Client Secret** → `MP_CLIENT_ID`, `MP_CLIENT_SECRET`.
- **URL de redireccionamiento (OAuth):** `https://<dominio>/api/mp/callback`.
- **Webhooks:** no hace falta configurarlos en el panel (cada preferencia manda su `notification_url`).
  Si se configuran, copiar la "clave secreta" a `MP_WEBHOOK_SECRET` para validar la firma.
- `TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`): cifra los tokens de cada negocio. **No rotarla** sin re-conectar las cuentas.

## Probar en local
- Mercado Pago no acepta `localhost` en `back_urls` ni `notification_url` → hace falta un túnel https:
  ```
  cloudflared tunnel --url http://localhost:3100          # da https://xxxx.trycloudflare.com
  APP_URL=https://xxxx.trycloudflare.com npm run dev       # en otra terminal
  ```
  (`next.config.ts` permite `*.trycloudflare.com` solo en desarrollo.)
- En Ajustes, "Usar cuenta de prueba (solo local)" conecta `MP_TEST_ACCESS_TOKEN` sin OAuth.
- Pagar en **ventana de incógnito** logueado con la **cuenta de prueba comprador**.
  Tarjeta: Mastercard 5031 7557 3453 0604, CVV 123, venc. 11/30, DNI 12345678.
  Titular `APRO` = aprobado, `OTHE` = rechazado.
- Sin túnel igual funciona a medias: el pago se concilia cuando corre el cron.

## Pendiente
- Probar el OAuth real con un barbero (necesita dominio con https).
- Comisión de TurnOS por seña (`marketplace_fee`): no se usa; el negocio es la suscripción.
