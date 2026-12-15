# Avance — corrección CEO + plan de deuda técnica (2026-12-15)

Documento de seguimiento por límite de contexto/tokens. Actualizar en cada avance.

## Contexto

- `main@9d1f369` desplegado en producción (`https://imposter.manu-07games.workers.dev`, versión `63d4c638-8ace-4794-aa9e-ec1468d36cba`).
- Reporte del usuario: la página de resumen del panel CEO vuelve a desbordar en móvil (captura no legible por el modelo; se corrigió por causas probables de overflow en 320-390px).
- Restricción: no commit/push/deploy sin validación explícita.

## Avance 1 (hecho, local, sin commit)

### Fix de overflow (CEO)

- `src/components/ceo/CeoOverviewTab.tsx`
  - KPIs: `grid-cols-1` en móvil angosto + `min-[420px]:grid-cols-2` (antes `grid-cols-2` fijo). Evita overflow con montos/porcentajes.
  - Header “Datos / Actualizar”: contenedor `min-w-0 flex-wrap`.
  - Tendencia: `min-w-[260px]` en móvil (`sm:min-w-[320px]`) en vez de `min-w-[320px]` fijo.
- `src/components/ceo/ui.tsx`
  - `CeoSection`: acción con `min-w-0 flex-wrap`; bloque título `flex-1 min-w-0`.
  - `CeoAuditList`: fecha/dispositivo con `flex-wrap` + `break-words`.
- Consistencia responsive (mismo patrón): `CeoMetricsTab.tsx`, `CeoPaymentsTab.tsx`, `CeoTestersTab.tsx` (grillas KPI a `min-[420px]:grid-cols-2`).

### Gates

- `npm run format` OK
- `npx tsc --noEmit` OK
- `npm run lint` OK (sin warnings)
- `npm run test` OK (47/47)

## Auditoría de deuda técnica (resumen)

- Salud: build verde; sin `any` propio (solo `routeTree.gen.ts` generado) ni TODO/FIXME/HACK propios.
- Hotspots de tamaño: `src/lib/coupon-server.ts` (2169), `src/routes/index.tsx` (2124), `src/components/game/OnlineRoomModal.tsx` (1083), `src/lib/room-server.ts` (766), `src/routes/ceo.tsx` (702).
- Tests: 6 archivos / 47 casos (`app-routing`, `money-flows`, `qr`, `room-chat`, `security-expiry`, `storage`). Falta cobertura de server-fns críticas (pagos/fundadores/cupones), sala (transiciones), voz, UI CEO, telemetría.
- Riesgo operativo: QA real 2 teléfonos pendiente (voz/chat/QR/compartir); Discord mal ruteado (falta `DISCORD_PAYMENTS_WEBHOOK_URL` y el fundador caía en métricas).
- Otros: `index.tsx` monolito; varios `catch { /* ignore */ }` en polling; accesibilidad/foco incompleta en modales; config pago duplicada cliente/servidor; observabilidad limitada.

## Avance 2 (hecho, local, sin commit)

### Tests agregados (deuda de cobertura)

- `src/test/payment-config.test.ts` (5 tests): saneamiento de config (trim/defaults/tasa inválida/enabled), precios/títulos por plan, monto USD (amountUsd explícito vs fallback por plan/fundador).
- `src/test/result-card.test.ts` (2 tests): share nativo con archivo imagen; fallback a texto+portapapeles cuando no hay canvas/share de archivos.

### Hallazgo pequeño (no corregido)

- `sanitizePaymentConfig` recorta espacios pero no limita longitud de campos (banco/titular/etc.). No es bug activo reportado; anotar si se quiere endurecer.

### Gates

- `npm run format` OK
- `npx tsc --noEmit` OK
- `npm run lint` OK
- `npm run test` OK (**55/55**, antes 47/47)

## Avance 3 (hecho, local, sin commit)

### Fix de contraste modo claro (CEO) — reportado por usuario en móvil

- **Causa:** el panel usa `data-theme="light"`, pero los componentes CEO usaban paleta de tema oscuro (`text-amber/emerald/rose/blue/purple-300/400`, banners `text-*-50`, diálogo oscuro `bg-[oklch...]`, chips con `bg-black/*`, tarjetas de conversión con texto blanco sobre fondo negro).
- **`src/components/ceo/ui.tsx`**: tonos de acento `*-300 -> *-700` con fondos `*-50`/bordes `*-300`; banners `*-900` sobre `*-50` (legibles); botón `danger` legible en claro; chip activo ámbar legible; link ámbar legible; diálogo de confirmación pasado a blanco/borde slate (consistente con modo claro); iconos de auditoría legibles; contador de chip legible.
- **`src/routes/ceo.tsx`**: nav activo mantiene fondo oscuro pero texto `amber-100` (contraste correcto); badge activo legible.
- **Causa raíz del "fondo azul" que aún se veía tras el primer fix:** `data-theme="light"` estaba solo en `<main>`, por lo que `html[data-theme="light"]` no aplicaba y el body seguía con el fondo azul oscuro del tema por defecto. Solución: `useEffect` que fuerza `data-theme="light"` en `<html>` al entrar al CEO (restaurando el valor previo al salir), `bg-slate-100` en el `<main>` y un wrapper `max-w-7xl` interno para mantener el ancho. Además se corrigió el mojibake restante en “Métricas”, “bóveda” y “telemetría”.
- **Validación del usuario:** confirmó en celular/navegador (pestaña incógnita, URL LAN) que el panel ya se ve claro y legible. El problema anterior era caché/PWA + la causa raíz de tema descrita arriba.
- **`CeoPaymentsTab.tsx`, `CeoFoundersTab.tsx`, `CeoTestersTab.tsx`, `CeoMetricsTab.tsx`, `CeoSecurityTab.tsx`, `CeoOverviewTab.tsx`**: acentos oscuros reemplazados por equivalentes legibles en claro; tarjetas sin `bg-black`+texto blanco; corrección de mojibake en etiquetas (Telemetría/Auditoría/Pago Móvil/Bolívares/Conversión/Diagnóstico).

### Gates

- `npm run format` OK
- `npx tsc --noEmit` OK
- `npm run lint` OK
- `npm run test` OK (**55/55**)

## Avance 4 (hecho, local, sin commit)

### Tests de ruteo Discord

- `src/test/discord-routing.test.ts` (4 tests): cobros van a `DISCORD_PAYMENTS_WEBHOOK_URL` y nunca a métricas; fundadores van a `DISCORD_FOUNDER_WEBHOOK_URL`; si falla el webhook de fundadores y Atlas, cae a pagos antes que a métricas; telemetría usa el webhook general.
- Contrarresta el bug operativo reportado (todo caía en #métricas) con regresión automática, sin tocar la lógica de `coupon-server.ts`.

### Gates

- `npm run format` OK
- `npx tsc --noEmit` OK
- `npm run lint` OK
- `npm run test` OK (**59/59**, antes 55/55)

## Estado del plan

1. [BLOQUEADO POR USUARIO] QA móvil real (2 teléfonos) para voz/chat/QR/compartir. Overflow del Resumen CEO: corregido y confirmado; contraste claro: corregido y **validado por el usuario en celular**.
2. [AVANZADO] Tests críticos: cubiertos money-flows, room-chat, storage, qr, security-expiry, payment-config, result-card. Falta: server-fns de cobros/fundadores/cupones y transiciones de sala (helpers internos no exportados / acoplados a storage/env).
3. [PENDIENTE - manual/config] Discord: crear/corregir `DISCORD_PAYMENTS_WEBHOOK_URL` y verificar `DISCORD_FOUNDER_WEBHOOK_URL`; probar con botón Diagnóstico en `/ceo → Cobros` (ruteo ya cubierto por tests). Verificar primer backup R2 tras un guardado de bóveda.
4. [PENDIENTE] Partir `coupon-server.ts` por dominio.
5. [PENDIENTE] Extraer `index.tsx` por fase.
6. [PENDIENTE] Smoke E2E Playwright.

## Siguiente paso recomendado

- Usuario: validación visual de CEO completada. Quedan pendientes manuales: Discord (3 webhooks + botón diagnóstico) y primer snapshot R2; QA de 2 teléfonos cuando haya disponibilidad.
- Código (siguiente): tests de `room-server`/server-fns o refactor seguro; endurecer `sanitizePaymentConfig` con límites de longitud (decisión pequeña). No push/deploy sin aprobación explícita.
