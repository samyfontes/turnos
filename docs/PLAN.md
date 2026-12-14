# TurnOS v2 — Plan de reconstrucción

> Estado: **aprobado, en construcción** · actualizado 2026-12-10
> Repos viejos (`turn-OS-backend/frontend/mobile`) quedan como referencia, no se migra código.

## 1. Qué vendemos (y qué no)

**A quién:** barberías de 2–4 sillones en Mendoza (Gran Mendoza).

**Promesa:** *"Menos faltas y turnos señados, sin contestar WhatsApp todo el día."*

No vendemos "un link de turnos" (hay gratis). Vendemos:
1. **Seña con Mercado Pago al reservar** → el que falta, pierde la seña, no el barbero.
2. **Recordatorio automático 24 h antes** con botón confirmar / cancelar → libera el turno a tiempo.
3. Agenda + link público como base (necesaria, no diferencial).

**Regla de copy:** no se promete nada que no esté en producción. Sin testimonios hasta tener clientes reales.

## 2. Alcance

### V1 (vendible)
- Alta de negocio, profesionales, servicios (duración, precio, seña), horarios y francos.
- Página pública `turn-os.com/<slug>`: servicio → profesional → horario → datos → (seña) → confirmado.
- Agenda del día / semana para el dueño y cada profesional (mobile-first, PWA instalable).
- Turnos manuales (los que siguen llegando por WhatsApp se cargan en 3 toques).
- Email de confirmación + **recordatorio 24 h** con links firmados de confirmar / cancelar.
- **Seña con Mercado Pago**: la plata va a la cuenta MP del barbero (OAuth), no a la nuestra.
- **Suscripción de TurnOS** con Mercado Pago (preapproval), prueba con vencimiento real, bloqueo suave al vencer.
- Arquitectura de notificaciones con canales enchufables (email hoy, WhatsApp en V2).

### V2 (después de tener clientes pagos)
- WhatsApp Business API (adapter nuevo sobre la misma outbox).
- Lista de espera / reubicación automática de turnos cancelados.
- Reportes (faltas evitadas, señas cobradas, ocupación).

### Fuera de alcance
App nativa, i18n (solo español AR), inventario, marketing, marketplace.

## 3. Stack

| Pieza | Elección | Por qué |
|---|---|---|
| App | **Next.js (App Router) + TypeScript**, un solo repo | Un deploy, un lenguaje |
| UI | Tailwind + shadcn/ui, mobile-first, PWA | El barbero usa el celular |
| DB | **Postgres** + Prisma | Exclusion constraints para anti-doble-turno |
| Auth | better-auth: mail + contraseña, código por mail, Google / Facebook | En iOS la app instalada no comparte sesión con Safari: el login no puede depender de un link del mail (2026-12-14) |
| Email | Resend (o Brevo, ya hay cuenta) | Templates en React Email |
| Pagos | Mercado Pago: Checkout Pro + OAuth (señas), Preapproval (suscripción) | Es lo que usa todo el mundo en AR |
| Jobs | Cron cada 5 min → dispatcher de outbox | Sin infraestructura de colas |
| Hosting | **Vercel + Neon** (free/hobby al inicio) | Cero ops: nadie se cae un sábado por el droplet |
| Errores | Sentry | Enterarse antes que el cliente |

Zona horaria fija del negocio (`America/Argentina/Mendoza`), todo se guarda en UTC.

## 4. Diseño clave

### Modelo (resumen)
```
Business(slug, name, timezone, depositPolicy, mpAccount→)
  ├─ Staff(name, userId?)            ─┐
  ├─ Service(name, durationMin, price, depositAmount)
  ├─ StaffService                     │
  ├─ WorkingHours(staff, weekday, start, end)   // turnos partidos = varias filas
  ├─ TimeOff(staff, from, to)        ─┘
  ├─ Customer(name, phone, email)     // por negocio; teléfono = clave
  ├─ Booking(staff, service, customer, startsAt, endsAt, status, source, holdExpiresAt)
  │     status: HOLD → CONFIRMED → COMPLETED | CANCELLED | NO_SHOW
  ├─ Payment(booking, mpPreferenceId, mpPaymentId, amount, status)
  └─ Subscription(plan, status: TRIAL|ACTIVE|PAST_DUE|CANCELLED, trialEndsAt, mpPreapprovalId)
Notification(outbox): channel, template, to, payload, scheduledFor, status, attempts, sentAt
Membership(user, business, role: OWNER|STAFF)
```

### Anti doble turno (de verdad)
Exclusion constraint en Postgres sobre `(staffId, tstzrange(startsAt, endsAt))` para bookings en `HOLD|CONFIRMED`. La DB rechaza el choque aunque dos clientes reserven en el mismo milisegundo (el sistema viejo chequeaba y después insertaba: carrera).

### Flujo con seña
1. Cliente elige horario → `Booking HOLD` con `holdExpiresAt = now + 15 min` (bloquea el slot).
2. Se crea preferencia MP **en la cuenta del barbero** (token OAuth) → redirect a pagar.
3. Webhook MP `approved` → `CONFIRMED` + encolar confirmación y recordatorio.
4. Cron libera HOLDs vencidos. Webhooks idempotentes (por `mpPaymentId`).
5. Política de devolución (implementada): se devuelve la seña si cancela el negocio, si el cliente cancela dentro del plazo, o si pagó tarde y el horario ya lo tomó otro. **A validar con barberos** (algunos quieren quedarse la seña si el cliente cancela).

### Notificaciones (preparado para WhatsApp)
- El dominio nunca manda mensajes: **encola** en `Notification` (`template` + `payload`).
- `dispatcher` (cron) toma pendientes, resuelve canal por preferencia del negocio/cliente y llama a `ChannelAdapter.send()`.
- `interface ChannelAdapter { send(to, template, payload) }` → `EmailAdapter` en V1; `WhatsAppAdapter` en V2 (los templates se nombran igual que las plantillas que Meta exige aprobar).
- Reintentos con backoff, estado visible en el panel.

### Suscripción de TurnOS
- Alta = `TRIAL` 14 días, sin tarjeta.
- Al vencer sin pago: `PAST_DUE` → el panel avisa; la página pública **sigue andando 7 días** (no castigamos a sus clientes), después se pausa.
- Preapproval MP mensual; webhook actualiza estado. Precio en DB, ajustable sin deploy.

## 5. Precio (propuesta a validar)
- **Un plan:** ~ARS 20.000/mes por local hasta 4 profesionales; +ARS 4.000 por profesional extra. Ajuste trimestral por IPC avisado.
- **Pioneros (primeros 5):** 50% off 6 meses a cambio de feedback semanal y permiso de usar su caso.
- Las señas no tienen comisión de TurnOS en V1 (argumento de venta; se revisa después).

## 6. Hitos (5–10 h/semana ⇒ ~25–35 h/mes)

| # | Hito | Horas aprox. | Sale con |
|---|---|---|---|
| M0 | **Ventas primero**: 10 charlas con barberías (de los leads), validar seña + precio, conseguir 2 "pioneros" | 6 h (en paralelo a M1) | 2 barberías comprometidas a probar |
| M1 | Base: scaffold, auth, negocio, staff, servicios, horarios, página pública, agenda, email de confirmación, deploy | 25 h | Pioneros usando agenda + link |
| M2 | Outbox + recordatorio 24 h + confirmar/cancelar | 12 h | Primer "faltas evitadas" |
| M3 | Señas MP (OAuth + Checkout Pro + webhooks + holds) | 20 h | **Diferencial vendible** |
| M4 | Suscripción MP + trial + bloqueo suave | 12 h | **Primer cobro** |
| — | Landing nueva honesta + onboarding guiado | 6 h | Venta a los 50 leads |
| V2 | WhatsAppAdapter | 10–15 h | — |

Total V1 ≈ 80 h ⇒ **~2,5–3 meses** a este ritmo. Los pioneros entran en M1 (mes 1), no al final.

**Métrica de éxito a 90 días:** 3 barberías pagando, ≥10 reservas/semana por el link cada una, ≥1 renovó 2 meses seguidos.

## 6b. Progreso
- [x] **M1 base** — agenda, página pública, turno manual, servicios, equipo/horarios/francos, ajustes, onboarding con trial, login por magic link (reemplazado el 2026-12-14 por mail + contraseña y códigos, ver `docs/LOGIN.md`). Anti doble turno en DB.
- [x] **M2 (mayormente)** — outbox + dispatcher con reintentos, confirmación, recordatorio 24 h/2 h, página para confirmar/cancelar con link firmado, marcar "vino / no vino".
- [ ] Deploy (Vercel + Neon + Resend + dominio) — **siguiente**
- [x] **M3 señas Mercado Pago** — OAuth por negocio (tokens cifrados), Checkout Pro, HOLD 15 min, webhook + vuelta + cron conciliador, devolución automática, recuperar turno si pagó tarde. Probado de punta a punta en sandbox (2026-12-11). Config: `docs/MERCADOPAGO.md`.
- [x] **Recordar por WhatsApp (manual)** — botón en la agenda con el mensaje armado + link para confirmar; marca "Recordado"; aviso de turnos de mañana sin confirmar. Parche hasta V2.
- [x] **Página pública personalizada** — logo (achicado en el navegador, guardado en DB), Instagram, presentación, mapa; vista previa al compartir el link (Open Graph).
- [x] **`/admin`** — solo `ADMIN_EMAILS`: negocios en prueba/pagando/vencidos, ingreso mensual, uso por negocio (turnos, online, faltas, confirmaciones), qué le falta configurar; registrar pago manual, extender prueba, precio por negocio (pioneros).
- [ ] M4 suscripción automática · [ ] V2 WhatsApp
- [ ] M0 ventas: guion en `docs/VENTAS-M0.md`

## 7. Decisiones abiertas
- [ ] Resend vs Brevo.
- [ ] Dominio: reutilizar `turn-os.com` (apuntarlo a Vercel).
- [ ] Precio final tras M0.
- [ ] Seña: monto fijo por servicio vs % (V1: fijo por servicio, más simple de explicar).
