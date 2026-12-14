# TurnOS

Turnos online para barberías: los clientes reservan solos desde un link, les llega confirmación y
recordatorio, y el barbero maneja la agenda desde el celular. Plan y decisiones en [`docs/PLAN.md`](docs/PLAN.md).

## Stack
Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind 4 · Postgres + Prisma 7 · better-auth (mail + contraseña, códigos por mail, Google / Facebook) · Resend · Vitest.

## Arrancar en local
```bash
cp .env.example .env        # completar secretos: openssl rand -base64 32
docker compose up -d        # Postgres en :5433
npm install
npm run db:migrate          # aplica migraciones (incluye el constraint anti doble turno)
npm run db:seed             # barbería demo → http://localhost:3100/demo
npm run dev                 # http://localhost:3100
```
- **Login:** entrá con `demo@turnos.local` usando «Entrar con un código por mail» (o creale una contraseña con «Olvidé mi contraseña»). Sin `RESEND_API_KEY` los emails (incluidos los códigos) se imprimen en la consola de `npm run dev`. Detalle en `docs/LOGIN.md`.
- **Notificaciones:** se encolan en la tabla `Notification` y salen cuando corre el despachador:
  `curl -H "Authorization: Bearer $CRON_SECRET" localhost:3100/api/cron/dispatch`

## Tests
```bash
docker compose exec db psql -U turnos -c "create database turnos_test"   # una vez
DATABASE_URL=postgresql://turnos:turnos@localhost:5433/turnos_test npx prisma migrate deploy
npm test            # unitarios + integración contra Postgres real (incluye reservas concurrentes)
npm run typecheck && npm run lint && npm run build
```

## Arquitectura en 1 minuto
| Pieza | Dónde |
|---|---|
| Disponibilidad (pura, testeada) | `src/lib/availability.ts` |
| Crear / cancelar turnos | `src/lib/bookings.ts` |
| Anti doble turno | constraint `Booking_no_overlap` (EXCLUDE gist) en `prisma/migrations/*_init` |
| Notificaciones (outbox) | `src/lib/notifications/` — el dominio encola, el dispatcher entrega |
| Canales | `notifications/channels/` — `email.ts` hoy, `whatsapp.ts` (V2) con la misma interfaz |
| Links del cliente (confirmar/cancelar) | `src/lib/signed-links.ts` + `src/app/t/[token]` |
| Multi-negocio | `src/lib/tenant.ts` — toda query del panel filtra por `businessId` |

## Deploy (Vercel + Neon)
1. Crear DB en Neon → `DATABASE_URL`. `npx prisma migrate deploy`.
2. Importar el repo en Vercel, cargar las variables de `.env.example` (`APP_URL`/`BETTER_AUTH_URL` = dominio real).
3. Resend: verificar el dominio y cargar `RESEND_API_KEY`.
4. Cron: `vercel.json` define una Vercel Schedule cada 15 min (sirve en Hobby) que hace GET a `/api/cron/dispatch` con `CRON_SECRET`. Fuera de Vercel: cualquier cron con `curl -H "Authorization: Bearer $CRON_SECRET" $APP_URL/api/cron/dispatch`.
