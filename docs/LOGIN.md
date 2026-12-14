# Login

## Por qué así

En iOS, la app agregada a la pantalla de inicio y Safari **no comparten sesión**. Un link del mail
siempre se abre en Safari, así que el login por link dejaba la sesión iniciada en Safari y no en la app.
Por eso **todo el login pasa dentro de la app**: nada depende de tocar un link.

## Formas de entrar (better-auth, `src/lib/auth.ts`)

| Forma | Cómo | Notas |
|---|---|---|
| Mail + contraseña | Forma principal | Mínimo 8 caracteres |
| Crear cuenta | Mail + contraseña → código de 6 dígitos por mail → entra solo | El código confirma el email (una sola vez). Sin confirmar no entra |
| Código por mail | Pone el mail, le llega un código, lo escribe en la app | Para quien no tiene o no recuerda la contraseña |
| Olvidé mi contraseña | Código por mail + contraseña nueva | Sirve también para las cuentas viejas (de cuando se entraba por link), que no tienen contraseña |
| Google / Facebook | Botones, solo si están las credenciales | Ver abajo. En la app instalada en iOS pueden salir a Safari: probarlo |

- Los códigos vencen a los 10 minutos, permiten 5 intentos y se guardan hasheados.
- Límites de pedidos en `LIMITS` (`src/lib/rate-limit.ts`): por IP y por email.
- **Invitaciones de equipo:** solo se aceptan con el email verificado (`acceptPendingInvite`). Si no,
  cualquiera podría crear una cuenta con contraseña usando el email del invitado. La página de invitación
  arranca en «entrar con código», que ya verifica el email.

## Activar Google

1. En [Google Cloud Console](https://console.cloud.google.com/) → *APIs y servicios* → *Pantalla de consentimiento OAuth*: tipo **Externo**, nombre de la app, email de soporte.
2. *Credenciales* → *Crear credenciales* → *ID de cliente de OAuth* → **Aplicación web**.
3. *URI de redireccionamiento autorizados*: `https://<tu-dominio>/api/auth/callback/google` (y `http://localhost:3100/api/auth/callback/google` para probar local).
4. Cargar en Vercel (y en `.env.local`): `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`. Redeploy.
5. Publicar la app en la pantalla de consentimiento (si queda "en prueba", solo entran los usuarios de prueba).

## Activar Facebook

1. En [Meta for Developers](https://developers.facebook.com/) → *Crear app* → caso de uso **Autenticar y solicitar datos a usuarios con Inicio de sesión con Facebook**.
2. En *Inicio de sesión con Facebook* → *Configuración*: *URI de redireccionamiento de OAuth válidos* = `https://<tu-dominio>/api/auth/callback/facebook`.
3. Pedir el permiso `email` (viene en el caso de uso; revisar que esté habilitado).
4. *Configuración de la app* → *Básica*: copiar **Identificador de la app** y **Clave secreta**; completar URL de la política de privacidad (`/privacidad`) y de eliminación de datos.
5. Cargar en Vercel: `FACEBOOK_CLIENT_ID` y `FACEBOOK_CLIENT_SECRET`. Redeploy.
6. Pasar la app a modo **Activo** (en modo desarrollo solo entran los administradores y testers de la app).

Con las variables cargadas, el botón aparece solo en el login.
