# 📌 Pendientes técnicos — Imposter

Actualizado: **2026-11-28**

Checklist vivo de la auditoría. Marcar cada punto al completarlo y verificar el criterio de aceptación antes de desplegar.

---

## ✅ Bloque 1 — Build del Service Worker (HECHO)

Verificado el 2026-11-28:

- El script `build` ya **no** copia `dist/sw.js` sobre `.output/public/sw.js`.
- El `sw.js` servido en producción contiene `hashed-assets` y manifiesto de precache, y **ya no** usa `StaleWhileRevalidate`.
- El build inyecta el binding `IMPOSTER_KV` en `.output/server/wrangler.json`.

> Nota: `dist/sw.js` (del 12-11-2026) sigue en disco pero ya no se usa. Se puede borrar la carpeta `dist/` sin riesgo.

---

## ✅ Bloque 2 — Cerrar endpoints sin autorización (HECHO 2026-11-28)

- [x] `src/lib/coupon-server.ts` — `consumeSingleUseCouponServerFn`: `action: "reset"` exige `ceoToken` y ya **no acepta `discordWebhookUrl` del cliente** (el webhook sale de la config del CEO en KV, hidratada al arrancar).
- [x] `src/lib/coupon-server.ts` — `getCouponServerStatusServerFn`: exige `ceoToken` (responde `success: false` sin él).
- [x] `src/lib/coupon-server.ts` — `testDiscordWebhookServerFn`: exige `ceoToken` (nota: hoy no tiene ningún llamador en la UI; endpoint dormido pero blindado).
- [x] `src/lib/coupon-server.ts` — `getFounderGuestPassesServerFn`: exige `ceoToken` **o** código de fundador válido que coincida con el número; la auto-generación solo es alcanzable tras acreditar identidad.
- [x] `src/lib/coupon-server.ts` — `verifyCeoLoginServerFn`: rate-limit por IP real (`CF-Connecting-IP` → fallback `X-Forwarded-For`): 8 intentos / 15 min, contador en memoria + KV con TTL (`rl:ceo:<ip>`).
- [x] `src/components/ceo/CeoTestersTab.tsx` — recibe `token` y lo pasa a `consumeSingleUseCouponServerFn`.
- [x] `src/routes/ceo.tsx` — propaga el token a `CeoTestersTab` y a `fetchTesterStatuses` (que no consulta sin token).
- [x] `src/routes/index.tsx` — envía `founderCode` (de `localStorage`) al pedir los pases de invitado.

**Criterio de aceptación:** sin token, todos responden `success: false` / no autorizado; con token, el panel CEO sigue funcionando igual.

**Verificado en producción el 2026-11-28** (sondas RPC sin credenciales contra `/_serverFn/<id>`):
- `getCouponServerStatus` → `success: false, "No autorizado"`.
- `getFounderGuestPasses` #1 sin código → `"No autorizado"` (sin mutar la bóveda).
- `testDiscordWebhook` → `"No autorizado. Clave CEO no válida."`.
- `consumeSingleUseCoupon action=reset` → `allowed: false`, sin mutación.
- Control: `getPaymentConfig` (público) sigue respondiendo 200 con la config real.
- Nota: el middleware CSRF de TanStack (403 sin `Origin`) no protege contra scripts que falsifican el header; por eso el gate de token server-side es el que cuenta.
- Rate-limit del login: verificado por revisión de código y `tsc`; no se probó a martillazo en vivo para no bloquear la IP del CEO 15 minutos.

**Commit:** `095981d`. **Deploy donde quedó activo:** `0087c489` (desplegado a las 12:56, antes del commit).

---

## ✅ Bloque 3 — Expiración real de los pagos (HECHO 2026-11-28)

- [x] `src/lib/security.ts` — el token de compra lleva su vencimiento embebido (`T` + segundos Unix) o la marca de vitalicio (`P`); ya no depende de `localStorage`.
- [x] `src/lib/security.ts` — un token de compra vencido se rechaza aunque `PRO_EXPIRES` diga otra cosa.
- [x] `src/lib/coupon-server.ts` — `ensurePaymentEntitlement()` emite token y vencimiento **una sola vez**, anclados a `approvedAt`; consultar el estado ya no renueva el pase.
- [x] `src/lib/coupon-server.ts` — el token se emite al aprobar el pago (y también para pagos antiguos, la primera vez que se consultan).
- [x] `src/routes/index.tsx` — `proExpiresAt` se deriva del propio token y hay revocación en caliente cada 30 s si el pase vence con la app abierta.
- [x] Tokens antiguos: se aceptan si tienen `PRO_EXPIRES` firmado y vigente; sin él solo valen en dispositivos con `impostor-founder-number` (fundadores vitalicios).
- [x] Tests nuevos en `src/test/security-expiry.test.ts` (6 casos). `tsc` limpio, 15/15 tests.

**Deploy:** versión `f46ebc04-9e94-44c0-ad56-25e346ed3983`.

**Efecto observable:** un pase de 24 h dura 24 h; borrar `impostor-pro-expires` ya no regala PRO permanente.

---

## 🧊 Backlog del audit (no urgente)

- [ ] P0-2: mover secretos de `security.ts` a módulo server-only y emitir sesiones desde el servidor.
- [ ] P1-6: `getOnlineRoomStateServerFn` filtra `word`, `impostorIndices` y `jesterIndex` a todos los jugadores.
- [ ] P1-7: `hasPro` de las salas viene del cliente (`OnlineRoomModal.tsx:201`).
- [ ] P1-8: empates de votación, desconectados que bloquean la ronda, `leave`/`kick`.
- [ ] P2-14: un `JSON.parse` corrupto aborta toda la hidratación de `index.tsx`.
- [ ] P2-15: validar `impostorCount` (NaN/negativo) y corregir el warning de hooks.
- [ ] P2-16: comprobar `proExpiresAt` en caliente. (resuelto con el Bloque 3)
- [ ] P2-17: temporizador basado en `Date.now()` (deriva y segundo plano).
- [ ] P2-18: Fisher-Yates en lugar de `sort(() => Math.random() - 0.5)`.
- [ ] P2-19: quitar `playPop` de cada tecla en `PhaseSetup`.
- [ ] P2-20: persistir/acotar telemetría y limpiar el listener `online`.
