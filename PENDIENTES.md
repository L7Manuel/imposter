# 📌 Pendientes técnicos — Imposter

---

## 🧭 Sesión 2026-12-14 — Fluidez, QR local y ruteo de Discord (EN LOCAL, sin commit/deploy)

**Producción:** intacta; no se desplegó nada en esta sesión.

**Hecho en local (gates en verde: `format`, `tsc`, `lint`, 34/34 tests, `build` con 0 secretos):**

- **QR local sin red** (`src/lib/qr.ts` + `src/components/QrCode.tsx`): `ShareModal` y `OnlineRoomModal` ya no dependen de `api.qrserver.com`; el QR es nítido, instantáneo y funciona offline. Tests en `src/test/qr.test.ts`.
- **Precarga en idle** de los chunks de modales (`src/lib/idle.ts` → `whenIdle`), para que la primera apertura no espere descarga.
- **Polling de la sala online**: sin re-render si `updatedAt` no cambió, fila de jugador memoizada y `remoteStreams` memoizado.
- **Chat de voz resiliente** (`src/lib/use-voice-chat.ts`): reconexión con backoff 1-2-4-8 s reutilizando Peer/MediaStream (no vuelve a pedir permiso de micrófono), mensajes de error claros y liberación del micrófono si se agotan los intentos.
- **Listas largas** con `content-visibility` (`.cv-auto`/`.cv-auto-row`) en métricas/pagos del CEO, filas de jugadores y mazo.
- **Arranque diferido**: cola de telemetría offline y primer chequeo de expiración PRO se ejecutan en idle tras el primer paint.
- **P2-15 (en local)**: `impostorCount` saneado al cargar, al actualizar y en el servidor; warning de hooks en `OnlineRoomModal` eliminado.
- **Contraste**: `CeoConfirmDialog` (reinicio de métricas) tenía texto oscuro sobre fondo oscuro; corregido a texto claro.
- **Ruteo Discord por canal**: `sendDiscordWebhookEmbed` acepta `pagos | fundador | metricas`; los eventos de fundador (solicitud, aprobación, activación, pase de embajador) van a `fundador` con `DISCORD_FOUNDER_WEBHOOK_URL` y fallback para no perder alertas.

**Pendiente antes de publicar:**

- [ ] QA del CEO en `npm run dev` (checklist: voz con 2+ teléfonos, QR escaneable, modales instantáneos, upsell post-victoria, reinicio de métricas, `impostor-count` corrupto en localStorage).
- [ ] Configurar `DISCORD_FOUNDER_WEBHOOK_URL` en Cloudflare; confirmar que Atlas acepta `category:"fundador"` (si no, el fallback de Atlas no rutea fundador, aunque el webhook dedicado sí).
- [ ] Validación del CEO → commit/push/deploy manual.

---

## 🧭 Estado al cierre de la sesión 2026-12-09 — Catálogo de 11 categorías y legibilidad del resultado

**Producción:** Worker `imposter` desplegado; versión `b5780343-93fe-42bc-be7d-d9b2ff5181f8` sirviendo los assets nuevos (`routes-CqCB5F0-.js`).
**GitHub:** `main` con commits `213305e` (fix de resultado), `e6c149d` y `253db4b` (docs); working tree limpio.

- **Retiro total de Fiesta +18**: se eliminaron la categoría, sus 60 palabras, el modal de PIN parental, el control en Configuración, la tarjeta del mazo, la telemetría (`isAdult`) y las menciones del bot. El catálogo queda en **11 categorías oficiales (550 palabras: 3 base de 50 + 8 PRO de 50)**.
- **Fix de legibilidad en el resultado**: la tarjeta de palabras separa _Inocentes_ e _Infiltrado_ en recuadros con color, altura mínima y `break-words`, para que palabras largas (ej. _Médanos de Coro_) no se vean diminutas ni se recorten.
- **Documentación sincronizada**: `README.md`, `ROADMAP_MEJORAS.md`, `SEGURIDAD.md` (12 blindajes), `CEO_CONFIDENCIAL.md` (6 pestañas del CEO), `instrucciones/PROJECT_BRAIN.md` y este archivo.
- **Gates:** `tsc` limpio, `lint` 0 errores, `18/18` tests y build con 0 secretos en el cliente.

---

## 🧭 Estado al cierre de la sesión 2026-12-05 — Cierre del experimento 2D y preservación de Cipher

**Producción:** versión `bbf6e32a-72ca-4a14-8911-70883ccedfab` (`v2.1.0`) completamente intacta, limpia y sin modificaciones.
**Experimento 2D:** Concluido y retirado por decisión del CEO. Los prototipos de mapas y el servidor auxiliar de salas (`rooms/`) han sido descartados y limpiados del working tree para enfocar el desarrollo en la PWA principal.
**Personaje Preservado:** Los assets originales del nuevo personaje **Cipher** (`Personaje.png` y `personajes assets.png`) han sido guardados de forma segura en `assets/ciphers/` para futuros desarrollos.

---

## 🧭 Estado al cierre de la sesión 2026-12-01

**Producción:** versión `9982e392-382d-4b2c-989d-dd4a48cefdaa` en `imposter.manu-07games.workers.dev` (docs v2.0.3 desplegadas y verificadas: SW Workbox con precache de 30 entradas, fuentes autoalojadas, cabecera en dos filas, binding `IMPOSTER_KV` activo).
**GitHub:** `main` con commits `3ccb2c8` (docs) y `70144cf` (perf UI) ya pusheados.

**Diagnóstico Atlas ("no responde en Discord"):**

- No era un bug del bot ni del despliegue web (Cloudflare y Render son infraestructuras separadas).
- El servicio en Render estaba **suspendido/reiniciando** por el plan gratuito: `lastMessageReceived` en `null`, `initTime` 16:35Z del mismo día, y los mensajes de 16:31/16:36 quedaron sin respuesta porque Discord no reenvía mensajes enviados con el bot dormido.
- Tras un `!ping` real, Render respondió en ~2 s (gateway, intents y token sanos). Se borró la respuesta duplicada generada por la instancia local de diagnóstico y se detuvo esa instancia.
- **Pendiente opcional (requiere aprobación):** monitor externo de uptime cada 5 min contra `https://atlas-bot-2xh4.onrender.com` — el keep-alive interno no despierta un contenedor suspendido. Evitar push a `main` en horario de uso (Render redespliega y pierde la ventana de reinicio).
- **Guía completa de operación:** `instrucciones/PROJECT_BRAIN.md` → sección 7 «Operación del Bot Atlas (Render)».

---

## 🎯 Decisión de alcance 2026-12-05 — Próxima actualización «Modo Online Extendido»

**Aprobado por el CEO:** la gran actualización es **exclusiva del modo online**. El presencial (pass & play, wizard, escáner, votación y resultados) **no se modifica**; conserva su esencia original.

**Desarrollo local-primero:** todo se construye y prueba en local (`npm run dev`; salas con ventana normal + incógnito). Producción solo con aprobación explícita del CEO. En F2 los Durable Objects se emulan con `npx wrangler dev` sin costo; el entorno de prueba ya corre en el **plan gratuito** (DO con migración SQLite) y el plan de pago solo se evaluaría para producción (M4).

### F1 — «Protocolo Tareas» (online) — RETIRADO 2026-12-07

- **Retirado del código (2026-12-07, Opción B aprobada por el CEO):** la función no llegó a producción; se eliminaron UI, handlers, datos (`src/data/tasks.ts`), panel (`TaskPanel.tsx`) y pruebas (`room-tasks.test.ts`). El modo online conserva su flujo original.
- Tareas privadas por jugador en la sala (2-3 con PRO, 1 en Gratis), resolubles durante el debate; el impostor recibe tareas **falsas** que no suman al medidor.
- Medidor de tareas visible para todos; regla «Victoria por Tareas» (PRO) permite ganar a los inocentes sin votar.
- Sabotajes lite elegidos en secreto por el impostor (reactor acorta el reloj, comunicaciones inutiliza una tarea, luces reduce pistas). PRO.
- Botón de **Reunión de Emergencia** en la sala para saltar el debate a votación.
- Archivos tocados: `src/data/tasks.ts` y `src/components/game/TaskPanel.tsx` (nuevos), `src/components/game/OnlineRoomModal.tsx`, `src/components/game/index.ts`, `src/lib/room-server.ts` y `src/test/room-tasks.test.ts`.
- Verificación local (2026-12-05): build de producción servido con `npx wrangler dev` (KV local, sin cuenta ni costo). Sala de 3 pestañas: lobby muestra «Tareas: 1 por jugador»; panel por rol (inocente con medidor 0/2 y tarea asignada; impostor con aviso de tareas falsas); tarea de secuencia resuelta → medidor pasa a 1/2; la Reunión de Emergencia lleva a los tres a la votación. Sabotajes no probados en UI (requieren PRO real). La sala sobrevivió un reinicio del worker gracias a KV.
- Hallazgo (resuelto 2026-12-05, aprobado por el CEO): `npm run dev` no hidrataba el cliente porque `room-server.ts` y `coupon-server.ts` importaban estáticamente `security-server.ts` y su tripwire se disparaba en el grafo del navegador. Se renombró a `security.server.ts` (convención `*.server.*` de TanStack Start) y se actualizaron imports, tests y docs. El renombre por sí solo no bastaba: `@lovable.dev/vite-tanstack-config` reemplaza las reglas de import-protection con `client.files: ["**/server/**"]` (se pierde `**/*.server.*`) y `behavior: "error"`. Se añadió en `vite.config.ts` `tanstackStart.importProtection = { behavior: { dev: "mock", build: "error" }, client: { files: ["**/*.server.*"] } }`. Verificado en dev: el cliente recibe el módulo enmascarado (mock), hidratación activa (214 nodos React) y el wizard responde a clics. Producción nunca estuvo afectada (el bundle no contenía el tripwire).
- No toca `sw.js`, manifest, `assetlinks.json` ni la rama presencial.

### F2 — MVP del mapa 2D (posterior a F1)

- Worker independiente `rooms/` con `RoomDO` (Durable Objects) y despliegue propio (`cd rooms && npm run deploy`); la app se conecta por WebSocket (snapshot 20 Hz + interpolación).
- Un mapa de 6-7 zonas, kill por proximidad+cooldown validado en servidor, vents, reportes, niebla de visión por rol y estaciones de tarea que reutilizan los minijuegos de F1.
- Reunión de emergencia puentea a la votación existente. Requiere `connect-src` en `public/_headers`; el entorno de prueba funciona en el plan gratuito y el plan de pago solo se evaluaría para producción (M4).

---

## 🧭 Estado al cierre de la sesión 2026-11-29 (GUÍA DE CONTINUIDAD)

**Producción:** versión `be9e76f4-2c3c-4ea1-aeec-437bf8f2538c` en `imposter.manu-07games.workers.dev`.
**GitHub:** `main` sincronizado, working tree limpio al cierre (commit `37d06f1` + docs de este commit).
**Versiones:** código y docs en `v2.0.3` (package.json incluido).

**Completado en esta sesión (los 3 niveles del kit premium + seguridad + salas + Atlas + contenido):**

- Bloques 1-8 de este archivo (seguridad total server-only, salas online seguras y sin bloqueos, expiración real de pagos, criollo VE, generador de cupones, robustez P2).
- Atlas v1.3.0: personalidad venezolana + canal `#pagos-imposter` (el bot corre en Render y redeploya al pushear a main).
- Kit premium de 3 niveles: volteo 3D del escáner, carta de membresía compartible, tickets de invitado, splash de arranque, contraste de tema claro arreglado (excepción `.on-dark`).

**Qué hacer al iniciar la próxima sesión:**

1. Leer este archivo completo + `instrucciones/PROJECT_BRAIN.md` (sección 4.B de seguridad y la técnica de sondeos RPC) + `instrucciones/system prompt_historial.md`.
2. Verificar estado con: `git status`, `git log --oneline -5`, `npx tsc --noEmit`, `npm test`, y `npx wrangler deployments list --name imposter` (los deploy más recientes primero van al final de la lista).
3. Recomprobar el contraste del tema claro en el teléfono si el CEO reporta algo nuevo (las reglas viven en `src/styles.css`, bloque "CONTRASTE EN TEMA CLARO").

**Sugerencias aprobadas — ESTADO:**

- ✅ **Lote viral HECHO (2026-11-29, commit `37d06f1`, deploy `be9e76f4`)**: tarjeta de resultado compartible como imagen (canvas con color por bando), Marcador de la Noche con MVP y reset.
- ⏳ **Upsell post-victoria** (tarjeta efímera tras el confeti con CTA al paywall): siguiente en la cola.
- 🧪 **Tests de los flujos de dinero**: tras el upsell.
- 🧪 **Tests de los flujos de dinero**: canje unificado, aprobación de pagos, expiración (hoy blindados por código pero poco testeados).
- 📱 La **splash nativa de la APK** requiere recompilar Android desde `C:UsersLermitDesktopImposter-Android` (fuera de este repo); el splash web ya está implementado.

**Reglas que NO cambian (releído rápido):**

- Nada de código cliente importa `security.server.ts`; la puerta `scripts/verify-no-client-secrets.cjs` falla el deploy si un secreto llega al bundle.
- El `sw.js` de `.output/public` siempre es el de Workbox; `assetlinks.json` intocable; `npm run deploy` inyecta `IMPOSTER_KV`.
- CI en GitHub Actions: RECHAZADO por decisión del CEO (no insistir).

---

Actualizado: **2026-12-09**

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

## ✅ Bloque 4 — P0-2: secretos server-only y sesiones emitidas por el servidor (HECHO 2026-11-28)

- [x] `src/lib/security.server.ts` (nuevo, server-only): TODAS las sales, sellos y semillas de cifrado (`CODE_SALT`, `VERIFY_SALT`, `FOUNDER_SECRET`, `CEO_DYNAMIC_SECRET`, `CEO_ROTATED_SEAL`, `PURCHASE_SEAL`, bóveda VIP) y las funciones que dependen de ellos. Tripwire runtime si se evalúa en el navegador.
- [x] `src/lib/security.ts` queda client-safe: `sha256` (con test de vectores RFC 6234), `STORAGE_KEYS`, hashes VIP (públicos, no forjan nada), `parsePurchaseToken` y `readLocalProSession` (gating local sin secretos).
- [x] Sesiones emitidas desde el servidor: `redeemAccessCodeServerFn` verifica y **emite** el token canónico (kind P/T) para todos los roles (CEO, VIP ilimitado, VIP 48h, fundador vitalicio, pase de invitado). El cliente solo envía el texto crudo.
- [x] `getDecryptedVipCodesServerFn` + `generateCeoCandidateKeyServerFn`: descifrado VIP y firma de llaves candidatas ahora en el edge. `checkCeoAuthServerFn` y `rotateCeoMasterKeyServerFn` devuelven `codes`/`candidateKey`/`nextCandidate`.
- [x] `migrateProSessionServerFn`: migra sesiones heredadas (VIP ilimitado, cupones antiguos, fundadores grandfathered acreditados contra la bóveda FNDR) a tokens canónicos; el arranque en `index.tsx` lo invoca automáticamente para sesiones `legacy`.
- [x] Login CEO 100% server-side (`verifyCeoLoginInternal` compartido con el canje): eliminado el fallback local que usaba secretos. La revocación por llave rotada se pasa como parámetro (`activeCeoHash`).
- [x] `FounderPassesModal` muestra los códigos que emite el servidor (ya no deriva pases en el cliente).
- [x] **Puerta de build anti-secretos**: `scripts/verify-no-client-secrets.cjs` escanea `.output/public` buscando 10 patrones de secreto; `npm run build`/`deploy` falla si hay fuga.
- [x] Tests: 19/19 (`security-expiry.test.ts` 10 en entorno node + `app-routing.test.tsx` migrado a server-side). `tsc` limpio, lint 0 errores.

**Deploy:** versión `9da5f094-6e30-4ba3-9be7-3708879787a0`.

**Verificado en producción:** 10 bundles cliente servidos escaneados → **0 fugas** de secretos. Sondas RPC sin credenciales: `redeemAccessCode` rechaza código inválido, `getDecryptedVipCodes`/`generateCeoCandidateKey` responden "No autorizado", `migrateProSession` rechaza tokens basura y `getPaymentConfig` (control público) sigue en 200. Canje positivo validado de punta a punta en local (fundador → role/token P/5 pases emitidos).

**Trade-off documentado:** el anti-F12 local de la fecha de expiración pierde la firma verificable en el cliente (verificar exige poseer el secreto); compensa el vencimiento embebido del token (Bloque 3), la migración de sesiones y toda la autoridad real server-side.

---

## ✅ Bloque 5 — P1-6/P1-7: salas online seguras (HECHO 2026-11-28)

- [x] P1-6: `getOnlineRoomStateServerFn` y TODAS las fns que devuelven sala ahora entregan una **vista filtrada por rol** (`buildRoomView`): durante ronda activa la palabra solo sale a inocentes/bufón, el señuelo solo al impostor, y `impostorIndices`/`jesterIndex` nunca salen del servidor; en `result` se revela todo. El rol propio llega resuelto (`selfIsImpostor`/`selfIsJester`); un espectador con el código no ve secretos.
- [x] P1-7: `hasPro` de la sala lo decide el servidor (`resolveServerPro`): exige token PRO real emitido por el servidor (o sesión CEO). Crear/configurar sala pidiendo PRO sin token real la deja en modo Gratis (6 jugadores, sin bufón). El modal envía el token almacenado.
- [x] E2E verificado en local (ronda completa: reveal → vote → result) y en producción `ee682a96`: sala con `hasPro:true` sin token ⇒ `hasPro: false`; espectador a ciegas; índices ocultos en `reveal`/`vote` y públicos en `result`.
- [x] `tsc` limpio, lint 0 errores, 19/19 tests, puerta de secretos en verde.

**Commit:** `ca386b0`.

---

## ✅ Bloque 6 — Legibilidad móvil según capturas del CEO (HECHO 2026-11-29)

- [x] Modal "Multijugador Online": eliminado el desborde horizontal en pantallas estrechas (`overflow-x-hidden` en el scroll, `min-w-0` en inputs flex, badges `shrink-0`, placeholder corto "EJ: MESA").
- [x] Contraste en tema claro: `text-amber-300/400` se oscurece automáticamente sobre vidrio claro (regla global en `styles.css`) y conserva su brillo sobre tarjetas `bg-black/*`.
- [x] Cobros: tarjetas de precios en negro 75% con texto blanco explícito (los montos Bs. ahora contrastan).
- [x] Textos: "Partidas Iniciadas (sin contar tu teléfono)", descripciones de modo sin truncate, pestaña "1. Mesa (N)" sin recortar.
- [x] Tipografía: interlineado global 1.6, textos pequeños 1.45.

**Commit:** `7252148`. **Deploy:** versión `c06ff9e8-7523-473f-b56a-9e872c78982e`.

---

## ✅ Bloque 7 — Atlas venezolano + canal de pagos + salas sin bloqueos (HECHO 2026-11-29)

- [x] **Atlas v1.3.0**: personalidad venezolana (directo, humor fino, modismos, sin formalidad de oficina); saludos, ping, error y embeds al tono; reglas de respuesta condensadas (completas, cero humo, accionables).
- [x] **Canal de pagos**: Atlas crea/routea `#pagos-imposter`; los embeds de monetización (`commerce_embed` con `category: "pagos"`) llegan al canal de pagos y ya no caen en `#metricas-imposter`. La app etiqueta todos sus embeds de negocio como "pagos" (`sendDiscordWebhookEmbed` → webhook dedicado `DISCORD_PAYMENTS_WEBHOOK_URL` si existe → Atlas → webhook general como último recurso).
- [x] **P1-8 salas online**: empates con re-votación automática (hasta 2, luego azar entre los más votados), "Contar Votos Ahora" para que un desconectado no bloquee la ronda, y Salir/Expulsar con remapeo de índices secretos, victoria de inocentes si el impostor abandona, vuelta al lobby con <3 jugadores y transferencia de mando si el host sale.
- [x] E2E local verificado (empates 1-3, conteo forzado, kick, transferencia). Deploy `4f8f1915`, commit `330d666`.

> Nota Atlas: el bot corre en Render (`atlas-bot-2xh4.onrender.com`); al pushear a `main` Render redeploya si el auto-deploy está activo. Verificar en Discord que aparece el canal `#pagos-imposter`.

---

## ✅ Bloque 8 — Criollo VE, generador de cupones del CEO y robustez P2 (HECHO 2026-11-29)

- [x] **Categoría Criollo VE** (PRO): 50 palabras venezolanas (comida criolla, modismos, lugares) + pares undercover con cruces entre categorías (Hallaca↔Tamales) + icono propio. Disponible presencial y en salas online (el servidor la toma de DEFAULT_CATEGORIES).
- [x] **Generador de cupones del CEO**: lotes de 5-20 códigos `VIP-XXXX-NN` (24h/48h/72h/7 días) desde `/ceo → Testers`. Validez en la bóveda KV (`customCoupons`), no en el código fuente; redención server-side vía `redeemAccessCodeServerFn` (token T emitido con duración del lote); Liberar + Eliminar por cupón; notificación a Discord #pagos-imposter.
- [x] **Robustez P2**: temporizador del debate anclado a deadline real (sin deriva ni estrangulamiento en segundo plano), Fisher-Yates en los 4 barajidos (reparto de roles, minijuego de votos, opciones finales), JSON.parse del boot protegidos (analytics y cupones usados), listener `online` de telemetría registrado una sola vez, `recentEvents` acotado a 30 en el servidor, y sin sonido por tecla en el registro de jugadores.

**Deploy:** versión `fbc7ff8f`. E2E del generador verificado en local (7 escenarios: sin token, generación, canje con token T, re-canje, registro, liberar/re-canjear, código basura).

---

## 🧊 Backlog del audit (no urgente)

- [x] P0-2: mover secretos de `security.ts` a módulo server-only y emitir sesiones desde el servidor. (resuelto con el Bloque 4)
- [x] P1-6: `getOnlineRoomStateServerFn` filtra `word`, `impostorIndices` y `jesterIndex` a todos los jugadores. (resuelto con el Bloque 5)
- [x] P1-7: `hasPro` de las salas viene del cliente (`OnlineRoomModal.tsx:201`). (resuelto con el Bloque 5)
- [x] P1-8: empates de votación, desconectados que bloquean la ronda, `leave`/`kick`. (resuelto con el Bloque 7)
- [x] P2-14: un `JSON.parse` corrupto aborta toda la hidratación de `index.tsx`. (resuelto con el Bloque 8)
- [x] P2-15: validar `impostorCount` (NaN/negativo) y corregir el warning de hooks. (resuelto en local el 2026-12-14; pendiente de deploy)
- [ ] P2-16: comprobar `proExpiresAt` en caliente. (resuelto con el Bloque 3)
- [x] P2-17: temporizador basado en `Date.now()` (deriva y segundo plano). (resuelto con el Bloque 8)
- [x] P2-18: Fisher-Yates en lugar de `sort(() => Math.random() - 0.5)`. (resuelto con el Bloque 8)
- [x] P2-19: quitar `playPop` de cada tecla en `PhaseSetup`. (resuelto con el Bloque 8)
- [x] P2-20: persistir/acotar telemetría y limpiar el listener `online`. (resuelto con el Bloque 8)

---

## ✅ Bloque 9 — Publicidad sutil, Novedades y retiro de listas personalizadas (HECHO 2026-12-05)

- [x] **Franja de patrocinio** en el paso de Tema, arriba de "REPARTIR CARTAS" (`src/data/ads.ts` + `src/components/AdSlot.tsx`); oculta para usuarios PRO. Cargar anuncios = editar `HOUSE_ADS` (id, título, texto, `active`).
- [x] **Aviso de actualización PWA**: `register-sw.ts` emite `impostor:update-ready` al cambiar el controller; `UpdateToast` (Recargar / Ahora no) -> al recargar `WhatsNewModal` muestra una vez por versión (`impostor-last-seen-version`) el changelog (`src/data/changelog.ts`).
- [x] **Retiro de Categorías Personalizadas**: eliminados estados/gestor en Ajustes, botón "Crear lista" del MAZO, fusión en `allCats` y beneficio del paywall. Al montar se limpia `localStorage.impostor-cats`; `sanitizeImportedCategories` y su test se retiraron por quedar sin uso. Las categorías oficiales llegan con cada actualización.
- [x] Versión `2.1.0` en `package.json` y changelog "Protocolo de Tareas".
- [x] Gates en verde: `tsc` limpio, lint 0 errores (1 warning preexistente `index.tsx:676`), 22/22 tests, build con 0 secretos en cliente; UI verificada en dev (Ajustes sin gestión de listas, MAZO sin "Crear lista", partida iniciada con Comida).

**Commit:** `4abe191`. **Deploy:** versión `bbf6e32a-72ca-4a14-8911-70883ccedfab` (workers.dev, HTTP 200). La limpieza de `impostor-cats` corre al primer arranque de la versión nueva.

---

## 🧹 Bloque 10 — Retiro del experimento Mapa 2D, chat de voz online y pulido del panel CEO (HECHO 2026-12-09)

- [x] **Mapa 2D cancelado y eliminado**: se retiraron los prototipos `mockups/mapa-2d` y `mockups/mapa-2d-pixi`, el Worker de prueba `rooms/` (Durable Object `RoomDO`), el plan `MAPA_2D.md` y el cierre `CIERRE_EXPERIMENTO_2D.md`. También se limpiaron sus referencias en `README.md`, `ROADMAP_MEJORAS.md`, `PENDIENTES.md`, `PROJECT_BRAIN.md`, `system prompt_historial.md`, `.gitignore` y `eslint.config.js`. **No se lanzará mapa 2D ni nada relacionado (M1/M2 descartados).**
- [x] **Microtareas retiradas**: el concepto de "microtareas/puntos de tarea" solo existía en el plan del mapa 2D; con su eliminación no queda ningún resto en la Sala Online ni en `src/`.
- [x] **Chat de voz en la Sala Online**: llamada P2P por WebRTC (PeerJS solo para señalización; el audio viaja directo entre teléfonos y no se graba). Botón **Unirme**, silenciar/activar micrófono, indicador de participantes y salida limpia al cerrar el modal. La presencia (`voiceParticipants`/`voiceMuted`) se sincroniza por `IMPOSTER_KV` con `updateOnlineVoiceServerFn`; el polling de 1,5 s reconcilia la malla y libera micrófonos de jugadores que salen.
- [x] **Panel CEO optimizado para Android**: `Resumen` reordena cabecera, KPIs, tendencia y accesos rápidos sin desbordes; navegación de 6 pestañas con objetivos táctiles de 44 px y scroll horizontal suave; header adaptable a 360 px.
- [x] **Contraste en Seguridad y avisos**: el bloque "Nueva llave maestra candidata" usa fondo sólido `slate-950`, borde ámbar reforzado y texto `amber-100`; `CeoFeedbackBanner`, `CeoAlertRow` y el toast PWA "Recargar / Ahora no" suben a texto claro sobre fondos con mayor opacidad y bordes visibles.
- [x] **Gates**: `npm run format`, `tsc`, `lint`, `test` y `build` en verde antes del deploy manual.

> `rooms/` y `mockups/` ya no existen en el repositorio. El deploy sigue siendo manual (`npm run deploy`) y no se dispara con el push.
