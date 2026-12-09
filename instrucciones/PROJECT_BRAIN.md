# 🧠 PROJECT BRAIN — PLANOS MAESTROS Y MANUAL DE VUELO DE IMPOSTER (v2.1.0)

> **Documento Oficial de Relevo Técnico y Arquitectura de Negocio**  
> **Para el CEO (L7Manuel) y cualquier Desarrollador o Inteligencia Artificial que trabaje en este proyecto.**  
> _Última actualización: 2026-12-09 (`v2.1.0` en producción, deploy `213305e`, docs `253db4b`) | Estado del Sistema: 100% Operativo en Producción. Seguridad server-only (secretos y sesiones emitidas por el servidor) + puerta de build anti-secretos + Rediseño integral por fases del **Centro de Mando Ejecutivo `/ceo`** (Resumen, Cobros, Fundadores, Cupones, Métricas, Seguridad) con auditoría unificada y rotación de llave maestra en caliente + catálogo simplificado a **11 categorías oficiales (~550 palabras)** tras el retiro total de Fiesta +18 (categoría, PIN parental y telemetría asociada) + categoría **Criollo VE** (50 palabras venezolanas, PRO) + salas online con filtrado por rol, empates, kick/leave y transferencia de host. Backlog del audit: en cero salvo 2 P2 de cosmética.

- La **F2 — Mapa 2D** fue **cancelada y eliminada por completo** (2026-12-09): se retiraron `mockups/`, `rooms/`, `MAPA_2D.md` y todas sus referencias; **no habrá M1/M2 ni microtareas**. En su lugar, la Sala Online incorpora **chat de voz P2P** (WebRTC + PeerJS para señalización) con micrófono del celular, silencio/activación y liberación automática al salir; el audio no se graba ni pasa por el servidor, que solo sincroniza presencia. El panel `/ceo` quedó optimizado para Android y con contraste reforzado en Seguridad y avisos.

---

## ⚡ 1. PROMPT DE ACTIVACIÓN INMEDIATA PARA CUALQUIER OTRA IA

_(Si en algún momento usas otra herramienta de IA, copia y pega el siguiente bloque exacto en el primer mensaje junto a este archivo):_

```text
Actúa como el Desarrollador Principal y Arquitecto de Software de "Imposter" (v2.1.0).
He cargado el archivo PROJECT_BRAIN.md que contiene la arquitectura completa, las decisiones de negocio, las reglas intocables y el mapa de código del repositorio.

Por favor confirma que entiendes:
1. El stack: TanStack Start (SSR/React 19) + Cloudflare Workers + Cloudflare KV (`IMPOSTER_KV`) + Vite + Nitro + Tailwind CSS v4 + Lucide React (0% emojis en la UI).
2. La infraestructura auxiliar: Bot de Discord "Atlas" en Node.js desplegado en Render (`https://atlas-bot-2xh4.onrender.com`).
3. La persistencia permanente: Todo el estado de negocio (`imposter:vault:v2`) y telemetría (`imposter:telemetry:v2`) se guarda en Cloudflare KV (`IMPOSTER_KV`, id `7180313d223a4cb795b35e141478d18c`) y en `.wrangler/` durante desarrollo local.
4. El filtro de telemetría: El dispositivo del CEO está excluido de métricas y alertas en Discord.
5. Los comandos de despliegue: `npm run deploy` compila, **verifica que ningún secreto llegue al bundle cliente**, inyecta `IMPOSTER_KV` en `.output/server/wrangler.json` y despliega en Cloudflare Workers (`--name imposter`).
6. El rendimiento: modales cargados con `React.lazy`, cronómetro de debate aislado en `PhaseDiscuss`, fuentes autoalojadas en `public/fonts`, Service Worker Workbox con precache de ~30 assets y Modo Rendimiento opcional (sin `backdrop-filter`).
7. La seguridad: credenciales y canjes 100% server-side (`security.server.ts` + `redeemAccessCodeServerFn`); el cliente solo almacena tokens emitidos por el servidor.

Dime que estás listo y cuál es el estado del proyecto para recibir mi primera instrucción.
```

---

## 🗺️ 2. EL MAPA DE LA CASA (ARQUITECTURA MODULAR v2.1.0)

Toda la aplicación está modularizada en TypeScript estricto y componentes desacoplados para mantener **60/120 FPS** en cualquier teléfono:

```
Imposter/
├── bot/
│   └── index.js                         # 🤖 Bot de Discord "Atlas" (Servidor Node en Render)
├── PENDIENTES.md                        # 📋 Bitácora de trabajo con bloques completados
├── public/                              # 📱 Manifiesto PWA, iconos, offline.html, _headers
│   └── fonts/                           # 🔤 4 woff2 autoalojados (Bungee + Space Grotesk, 0 Google Fonts)
├── src/
│   ├── components/
│   │   ├── CategoryIcon.tsx             # 🎨 Iconos vectoriales Lucide para todas las categorías
│   │   ├── ceo/                         # 👑 Pestañas modulares del Panel Ejecutivo (/ceo)
│   │   │   ├── CeoFoundersTab.tsx       #    • Gestión de los 100 Pases Fundador y sus 500 Pases de Invitado
│   │   │   ├── CeoPaymentsTab.tsx       #    • Aprobación en 1 toque, Pago Móvil, Binance Pay y Calculadora Bs
│   │   │   ├── CeoTestersTab.tsx        #    • Monitor de los 10 Cupones VIP (48h) con botón "Liberar" individual
│   │   │   └── CeoMetricsTab.tsx        #    • KPIs globales, radar de dispositivos, top categorías y Webhook
│   │   ├── game/                        # 🎮 Fases de Juego y Multijugador Online
│   │   │   ├── PhaseSetup.tsx           #    • Wizard de 3 pasos (1. Jugadores, 2. Reglas, 3. Categorías)
│   │   │   ├── PhaseReveal.tsx          #    • Escáner Biométrico de 2 zonas (visor superior + sensor inferior) + Pista Camaleón
│   │   │   ├── PhaseDiscuss.tsx         #    • Reloj radial de debate (cronómetro interno aislado) + Eventos Relámpago
│   │   │   ├── PhaseVote.tsx            #    • Mesa de votación táctil + Minijuego de 5 opciones del Impostor
│   │   │   ├── PhaseResult.tsx          #    • Pantalla de victoria con confeti + Ruleta de Retos
│   │   │   └── OnlineRoomModal.tsx      #    • Salas Online Multijugador con código de 4 letras en vivo
│   │   └── modals/                      # 🪟 Modales con montaje condicional (0 costo en reposo)
│   │       ├── PaywallModal.tsx         #    • Ventana de la Corona con 2 pestañas (Planes VIP | Canjear Código)
│   │       ├── FounderPassesModal.tsx   #    • Bóveda del Fundador con sus 5 Pases de Invitado para compartir
│   │       ├── SettingsModal.tsx        #    • Ajustes de sonido, vibración y acceso rápido
│   │       ├── ShareModal.tsx           #    • Código QR dinámico e invitación nativa
│   │       └── InstallPwaModal.tsx      #    • Guía e instalador nativo para Android e iOS
│   ├── data/
│   │   ├── categories.ts                # 📚 11 Categorías (Criollo VE incluida, +550 palabras), Pistas Camaleón y Retos
│   │   └── game-events.ts               # ⚡ Eventos Relámpago de ronda
│   ├── lib/
│   │   ├── payment-config.ts            # 💳 Precios de planes, cuentas Pago Móvil, Binance Pay y tipos
│   │   ├── security.ts                  # 🔒 Client-safe: sha256, STORAGE_KEYS, hashes VIP, parseo de tokens y sanitizador
│   │   ├── security.server.ts           # 🛡️ SERVER-ONLY: sales, sellos, bóveda VIP y emisión de sesiones (prohibido importar del cliente)
│   │   ├── coupon-server.ts             # 🎟️ RPC Server Functions + KV + canje unificado (redeemAccessCodeServerFn) + rate-limit CEO
│   │   ├── room-server.ts               # 🌐 Salas Online con vista filtrada por rol y PRO validado por el servidor
│   │   ├── telemetry.ts                 # 📊 Captura de eventos cliente (con filtro anti-CEO)
│   │   ├── telemetry-server.ts          # 🛰️ Persistencia KV de telemetría + Reenvío a Atlas y Discord
│   │   ├── audio-effects.ts             # 🔊 Motor de sonido sintetizado Web Audio API (0 latencia)
│   │   ├── confetti.tsx                 # 🎊 Motor de partículas en Canvas a 60 FPS
│   │   ├── pwa-install.ts               # 📲 Detección e instalación PWA (Android / iOS)
│   │   ├── register-sw.ts               # 🔄 Registro único del SW con updateViaCache "none" y recarga diferida
│   │   └── wake-lock.ts                 # 🔆 Mantiene la pantalla encendida durante las partidas
│   ├── routes/
│   │   ├── index.tsx                    # 🎮 Orquestador principal de partida y sincronización de estados
│   │   └── ceo.tsx                      # 👑 Centro de Mandos Ejecutivo (/ceo) con transición SPA Cero-Parpadeo
│   └── styles.css                       # 🎨 Tailwind v4, animaciones GPU (transform), modo bajo rendimiento y reduced-motion
├── instrucciones/
│   ├── PROJECT_BRAIN.md                 # 🧠 ESTE DOCUMENTO (Planos maestros)
│   └── system prompt_historial.md       # 🧭 Rol, reglas inquebrantables y fase actual
├── README.md                            # 📖 Documentación general del repositorio
├── ROADMAP_MEJORAS.md                   # 🚀 Estado de funcionalidades e hitos completados
├── SEGURIDAD.md                         # 🔒 Explicación técnica de los 12 blindajes de seguridad
├── CEO_CONFIDENCIAL.md                  # 🔐 Manual privado de credenciales (EXCLUIDO DE GIT en .gitignore)
├── scripts/
│   └── verify-no-client-secrets.cjs     # 🚪 Puerta de build: falla el deploy si un secreto llega al bundle cliente
└── package.json                         # 📦 Scripts de build (binding IMPOSTER_KV), test y deploy
```

---

## 💾 3. MEMORIA PERMANENTE EN CLOUDFLARE KV (`IMPOSTER_KV`)

A partir de `v2.0.1`, la aplicación cuenta con persistencia permanente en el Edge mediante el namespace oficial **`IMPOSTER_KV`** (`id: 7180313d223a4cb795b35e141478d18c`):

1. **Bóveda Comercial (`imposter:vault:v2` en `src/lib/coupon-server.ts`)**:
   - Guarda permanentemente:
     - `founders`: Los 100 Pases Fundador emitidos/reclamados y el estado de sus 500 Pases de Invitado (`FNDRXXXX-PX-YYY`).
     - `payments`: Historial de pagos pendientes, aprobados (incluyendo `founderNumber` y `founderCode` auto-entregados) y rechazados.
     - `paymentConfig`: Datos de Pago Móvil, Binance Pay, tasa Bs/\$, WhatsApp y precios editados desde `/ceo`.
     - `usedCoupons`: Estado de uso de los 10 cupones VIP de testers (48h) y sus liberaciones.
     - `activeCeoVerifyHash` & `ceoKeyMeta`: Estado de la Llave Maestra CEO activa y su versión de bóveda.
2. **Bóveda de Telemetría (`imposter:telemetry:v2` en `src/lib/telemetry-server.ts`)**:
   - Conserva el acumulado histórico de partidas iniciadas, partidas finalizadas, instalaciones PWA, vistas a la ventana de la Corona, desglose por dispositivo (Android / iOS / Desktop) y ranking de categorías.
3. **Sincronización Multi-Isolate (Cada 2 segundos) y Fallback Local**:
   - En producción usa `globalThis.__env__.IMPOSTER_KV`.
   - En modo desarrollo (`npm run dev`), persiste automáticamente en `.wrangler/imposter-vault-dev.json` y `.wrangler/imposter-telemetry-dev.json` (excluidos de Git).

---

## 👑 4. AUTO-ENTREGA DEL PASE FUNDADOR Y FLUJO DE COMPRA

1. **Reporte de Pago con Desbloqueo Provisional Instantáneo**:
   - Cuando un jugador reporta su transferencia de cualquier plan (24h, 72h, 30 días o Fundador Vitalicio \$9.99), recibe **acceso provisional inmediato** para que su fiesta no se detenga mientras el CEO revisa la referencia.
2. **Aprobación en 1 Toque en `/ceo` → `Cobros`**:
   - Si el pago corresponde al plan **`founder`** (Edición Fundador Vitalicio):
     - El servidor busca automáticamente el primer número de Fundador libre del `#1` al `#100`.
     - Genera su código oficial `FNDR-XXXX-YYYY` y sus **5 Pases de Invitado (`FNDRXXXX-P1-YYY` a `P5`)**.
     - Registra al comprador como Fundador activo en `IMPOSTER_KV` y adjunta `founderNumber` y `founderCode` al pago aprobado.
   - En el teléfono del comprador (que verifica el estado cada 4 segundos en segundo plano):
     - Se activa su insignia dorada permanente **`FUNDADOR #X`** en la cabecera.
     - Se abre automáticamente su **Bóveda de Fundador (`FounderPassesModal`)** con sus 5 pases de invitado listos para compartir por WhatsApp con sus amigos.

---

## 🛡️ 4.B ARQUITECTURA DE SEGURIDAD SERVER-ONLY (v2.0.3)

Desde `v2.0.3` la criptografía de credenciales es **exclusivamente del servidor**:

1. **Reparto de responsabilidades**:
   - `security.ts` (client-safe): `sha256`, `STORAGE_KEYS`, hashes VIP públicos, `parsePurchaseToken` y `readLocalProSession` (sin secretos ni lógica de forja).
   - `security.server.ts` (SERVER-ONLY): todas las sales y sellos (`CODE_SALT`, `VERIFY_SALT`, `FOUNDER_SECRET`, `CEO_DYNAMIC_SECRET`, `CEO_ROTATED_SEAL`, `PURCHASE_SEAL`, bóveda VIP cifrada) y las funciones de emisión/validación (`verifyAccessCode`, `createPurchaseApprovedToken`, `isValidStoredToken`, etc.). Tiene un tripwire que lanza error si se evalúa en el navegador.
2. **Canje unificado**: el cliente envía el texto crudo a `redeemAccessCodeServerFn`; el servidor verifica contra la bóveda, ejecuta el efecto (consumir cupón/pase, registrar fundador) y **emite el token de sesión canónico** (kind `P` vitalicio / `T` con vencimiento embebido). Sin conexión no hay canje.
3. **Salas online**: `room-server.ts` entrega una vista filtrada por rol (`buildRoomView`) — la palabra, el señuelo y los índices de impostor/bufón nunca salen del servidor durante la ronda — y el `hasPro` se acredita con un token PRO real (`resolveServerPro`).
4. **Puerta de build**: `scripts/verify-no-client-secrets.cjs` se ejecuta en cada `npm run build`/`deploy` y **falla el despliegue** si algún secreto aparece en `.output/public`. Jamás importes `security.server` desde componentes, rutas o librerías isomórficas.
5. **Regla de oro**: la validez real de cualquier token la confirma siempre el servidor; el gating local del cliente es solo para pintar la UI mientras el servidor no contradiga.

---

### Técnica de verificación RPC (legado de la sesión del 29-11-2026)

Para sondear server functions en producción o local (`wrangler dev .output/server/index.mjs --config .output/server/wrangler.json --port 8787`):

1. Los IDs de cada server fn (hash de 64 hex) se extraen de `.output/server/__23tanstack-start-server-fn-resolver-*.mjs` con regex de nombres.
2. POST a `/_serverFn/<id>` con headers `Content-Type: application/json`, `Accept: application/x-tss-framed, application/x-ndjson, application/json`, `x-tsr-serverFn: true` y `Origin` del propio host (el middleware CSRF rechaza con 403 sin él).
3. El cuerpo DEBE serializarse con seroval (`toJSONAsync({ data: {...} })` desde el node_modules del repo) — JSON plano da `Seroval Error (step: 3)`.
4. La respuesta es un nodo seroval: booleans `s:2=true, s:3=false, s:0=null`; el retorno vive bajo la clave `result` del wrapper `{result, error, context}`.
5. Solo sondas SIN efectos: nunca `action:"consume"` con hashes arbitrarios (mutan la bóveda); usar `action:"reset"` sin token para probar el gate.

## ⚡ 5. RENDIMIENTO, ARRANQUE Y PWA (v2.0.2)

### A. Interfaz móvil

- **Cabecera en dos filas**: título + subtítulo arriba y el dock (corona/PRO, QR, volumen, ajustes y marcador) en una fila propia a ancho completo, eliminando el recorte horizontal en pantallas de 360 px.
- **Viewport bloqueado**: `maximum-scale=1, user-scalable=no, viewport-fit=cover` y `overflow-x: hidden` global para evitar zoom accidental y desplazamiento lateral dentro de la TWA.

### B. Presupuesto de JavaScript y render

- **Modales bajo demanda**: `PaywallModal`, `OnlineRoomModal`, `SettingsModal`, `InstallPwaModal`, `ShareModal` y `FounderPassesModal` se cargan con `React.lazy` + `Suspense` solo al abrirse. El chunk de rutas bajó de ~192 KB a ~103 KB.
- **Cronómetro aislado**: el reloj del debate vive dentro de `PhaseDiscuss.tsx`; ya no re-renderiza el orquestador completo cada segundo.
- **Animaciones compuestas**: el láser del escáner usa `transform: translate3d` con `will-change`, y `transition-all` fue reemplazado por `transition` en los componentes interactivos.
- **Desenfoques acotados**: `backdrop-blur` se aplica solo en `sm:` y en overlays críticos; en móvil no hay blur salvo la ventana de resultado.

### C. Fuentes y assets

- **Fuentes autoalojadas** en `public/fonts/` (Bungee y Space Grotesk, 4 woff2 con `unicode-range`), precargadas en el `<head>`; ya no se hacen peticiones a Google Fonts.
- **Icono `icon-512.png`** recompreso de ~240 KB a ~160 KB sin pérdida visual.
- **Confetti**: máximo 100 partículas (40 en modo rendimiento) y desactivado con `prefers-reduced-motion`.

### D. Modo Rendimiento (opt-in)

- Interruptor en **Ajustes → Modo Rendimiento** que aplica `data-perf="low"` al `<html>`: elimina todos los `backdrop-filter` de la app.
- Se persiste en `localStorage["impostor-perf"]` y un script inline lo aplica **antes del primer paint**, junto con el tema claro.

### E. Service Worker (Workbox)

- `vite-plugin-pwa` genera `sw.js` con **precache de ~30 assets (~1,036 KiB)**, incluidas las 4 fuentes woff2, chunks con hash y `offline.html`.
- Rutas runtime: navegación `NetworkFirst`, assets con hash `CacheFirst`, JS/CSS/JSON y API `NetworkFirst`, imágenes y fuentes `CacheFirst`.
- **Regla de oro**: nunca copiar un `sw.js` manual/antiguo sobre `.output/public/sw.js`; el build debe dejar intacto el SW generado por Workbox para conservar el precache.
- El registro usa `updateViaCache: "none"`, comprueba actualizaciones al volver a primer plano y recarga de forma diferida (nunca durante una partida).

---

## 🕹️ 6. COMANDOS OFICIALES DE OPERACIÓN

Ejecuta estos comandos en PowerShell desde `c:\Users\Lermit\Desktop\Imposter`:

### A. Desarrollo Local

```powershell
npm run dev
```

Abre `http://localhost:8080`.

### B. Verificación de Calidad (Linter + Pruebas + Build)

```powershell
npx tsc --noEmit
npm run lint
npm test
npm run build
```

### C. Despliegue a Producción (Cloudflare Workers + KV)

```powershell
npm run deploy
```

1. Compila el cliente y el servidor SSR con Vite y Nitro.
2. Deja intacto el `sw.js` generado por Workbox (precache de ~30 assets, incluidas las fuentes).
3. Inyecta `kv_namespaces: [{ binding: "IMPOSTER_KV", id: "7180313d223a4cb795b35e141478d18c" }]` en `.output/server/wrangler.json`.
4. Publica en `https://imposter.manu-07games.workers.dev` con el Worker `imposter` (bindings esperados: `ASSETS` + `IMPOSTER_KV`).

> Importante: el despliegue web a Cloudflare **no** afecta a Atlas; es infraestructura separada (Render). Si Atlas deja de responder, la causa está en Render, no aquí.

---

## 📞 7. CHAT DE VOZ EN LA SALA ONLINE (WEBRTC P2P)

Desde el 2026-12-09 la Sala Online incluye chat de voz por micrófono. El experimento del mapa 2D (M1/M2) fue cancelado y eliminado por completo.

1. **Arquitectura:** WebRTC en malla (mesh) entre 2–15 jugadores. **PeerJS** se usa solo para señalización (offer/answer/ICE); el audio viaja P2P con DTLS-SRTP y **no se graba ni pasa por Cloudflare**.
2. **Presencia:** el servidor (`room-server.ts`) mantiene `voiceParticipants` y `voiceMuted` en `IMPOSTER_KV`; el cliente las actualiza con `updateOnlineVoiceServerFn`. El polling de la sala (1,5 s) reconcilia la malla y limpia micrófonos de jugadores que salen o son expulsados.
3. **Malla sin duplicados:** solo el jugador con el id lexicográficamente menor inicia la llamada; el resto contesta en `peer.on("call")`. El reconciliador corre cada 4 s y cierra llamadas de jugadores ausentes.
4. **UX:** botón **Unirme**, silenciar/activar, contador de conectados, silenciados marcados y salida limpia al cerrar el modal, cambiar de sala o perder la sesión. Si el navegador bloquea el autoplay, se muestra "Toca para activar el sonido".
5. **Permisos y errores:** se piden con `getUserMedia` (cancelación de eco, supresión de ruido y ganancia automática) y se muestran mensajes claros para permiso denegado, micrófono ocupado o inexistente.
6. **Regla de producción:** el deploy sigue siendo manual (`npm run deploy`); el push a GitHub no despliega.

---

## 🤖 8. OPERACIÓN DEL BOT ATLAS (RENDER) — GUÍA DE DIAGNÓSTICO

Atlas (`bot/index.js`, discord.js v14, intents Guilds / GuildMessages / MessageContent / DirectMessages) corre como Web Service en Render. Expone un health-check propio: `GET https://atlas-bot-2xh4.onrender.com` devuelve JSON con `ready`, `guilds`, `initTime`, `lastMessageReceived` y `lastDiscordError`; `POST /api/telemetry` recibe la telemetría de la app.

### A. Regla de oro: distinguir "dormido" de "caído"

1. `curl -s https://atlas-bot-2xh4.onrender.com` — si tarda 30-60 s y luego responde, el contenedor estaba **suspendido** y arrancó en frío (spin-up).
2. Compara `lastMessageReceived` con la hora de los mensajes sin responder. Si es `null` o anterior a esos mensajes, el bot estaba apagado en esa ventana y **Discord no reenvía mensajes perdidos**.
3. Revisa `initTime`: un arranque reciente del mismo día explica los mensajes ignorados.

### B. Causas conocidas (diagnóstico 2026-12-01)

- **Suspensión del plan gratuito de Render**: tras ~15 min sin tráfico HTTP el contenedor se duerme. El keep-alive interno del bot (cada 10 min a `RENDER_EXTERNAL_URL`) **no puede despertarlo**, porque vive dentro del proceso que se apaga.
- **Redeploy automático al pushear a `main`**: Render reinicia el servicio y se pierden los mensajes recibidos durante el reinicio (~1-2 min).
- El síntoma típico ("Atlas no responde") no implica token, intents ni permisos rotos; antes de tocar configuración, seguir el punto A.

### C. Mitigaciones (en orden de costo)

1. **Monitor externo de uptime** (UptimeRobot, cron-job.org, Better Stack…) golpeando `https://atlas-bot-2xh4.onrender.com` cada 5 min. Es la única forma de impedir la suspensión en el plan gratuito.
2. **Evitar push/despliegues a `main` en horario de uso** o desactivar el auto-deploy en Render.
3. **Plan pago o host sin suspensión** si se requiere disponibilidad 24/7.

### D. Reglas de prueba y seguridad

- Verificar el bot con un `!ping` real en Discord (`!ping` no pasa por filtros de bots; los mensajes de webhooks se ignoran a propósito por `author.bot`).
- **Nunca** dejar una segunda instancia (local u otra) corriendo con el mismo token: dos gateways con el mismo token generan **respuestas duplicadas** en los canales (ocurrió el 2026-12-01; se borró la copia). Al terminar una prueba local, detener el proceso de inmediato.
- Nunca escribir en documentación ni commits el `DISCORD_BOT_TOKEN` ni la URL de git con credenciales embebidas.
