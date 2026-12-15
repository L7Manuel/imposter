# 📚 Estudio: portabilidad de Imposter y atractivo del modo Online

**Fecha:** 2026-12-14
**Autor:** Agente (análisis estático del repositorio, sin cambios de código)
**Estado:** documento de estudio para lectura posterior

---

## 1. Resumen ejecutivo

1. **Portabilidad: buena noticia.** Imposter es una app TanStack Start + Nitro. No usa Durable Objects, R2, D1, Queues ni cron de Cloudflare. El único acoplamiento real de código es **`IMPOSTER_KV`** (una interfaz mínima `get/put/delete` usada en 4 archivos). Migrar a otro servidor es, sobre todo, cambiar el adaptador de almacenamiento y el pipeline de despliegue: **~3 a 5 días de desarrollo**, sin reescribir la app.
2. **Atractivo online: hay hueco claro.** La base (salas por código, QR, voz P2P, fases sincronizadas, PRO) está bien; lo que falta es **capa social y de retención**: chat de texto/reacciones, indicador de quién habla, revancha ágil, notificaciones, y sobre todo **producción de voz con TURN confiable** (hoy depende de TURN público). Detalle y prioridades en la sección 5.
3. **Ninguna de las dos cosas exige tocar producción ni el modo presencial.** Y la migración de host, si se hace, habilitaría mejoras online que en Cloudflare son caras (WebSocket con Durable Objects) y en Node son triviales.

---

## 2. Metodología

- Revisión estática de: `package.json`, `vite.config.ts`, `src/server.ts`, `src/lib/*` (coupon-server, room-server, telemetry-server, ceo-audit, use-voice-chat), `src/routes`, `src/components/ceo`, `src/components/game`, `public/_headers`, `public/.well-known/assetlinks.json`, `wrangler` generado en `.output/server`.
- Sin modificar código ni configuración.
- Límites: no se probó en dispositivo real; las estimaciones de esfuerzo son de ingeniería, no compromisos.

---

## 3. Arquitectura actual (resumen)

| Capa               | Tecnología                                                                       |
| ------------------ | -------------------------------------------------------------------------------- |
| Framework          | TanStack Start (React 19, SSR) + TanStack Router                                 |
| Build              | Vite 8 (Rolldown) + Nitro                                                        |
| Host               | Cloudflare Workers (preset por defecto de `@lovable.dev/vite-tanstack-config`)   |
| Persistencia       | `IMPOSTER_KV` (JSON completo en una clave: bóveda, salas, telemetría, auditoría) |
| Estáticos/PWA      | Assets del Worker + Service Worker Workbox                                       |
| Voz online         | WebRTC P2P con PeerJS (señalización) + STUN/TURN públicos                        |
| Servicios externos | Bot Atlas (Render), webhooks de Discord, Android APK (repo aparte)               |
| Deploy             | `npm run deploy` → `wrangler deploy --name imposter`                             |

Flujo de petición: navegador → Worker (`src/server.ts` como entrada SSR) → server functions (`createServerFn`) → `globalThis.__env__.IMPOSTER_KV` (inyectado por el runtime de Workers).

---

## 4. Portabilidad: qué tan atada está la app a Cloudflare

### 4.1 Acoplamientos detectados

| #   | Punto                                          | Dónde                                                                              | Severidad                         | Alternativa                                                                            |
| --- | ---------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------- |
| 1   | Binding `IMPOSTER_KV` vía `globalThis.__env__` | `coupon-server.ts`, `room-server.ts`, `telemetry-server.ts`, `ceo-audit.server.ts` | **Media** (único bloqueante real) | Adaptador a Redis, Postgres, SQLite, S3 o sistema de archivos                          |
| 2   | Interfaz KV usada                              | `get/put/delete` + `expirationTtl`                                                 | Baja                              | Cualquier storage key-value lo cubre; `expirationTtl` se emula con campo de expiración |
| 3   | Preset Nitro Cloudflare                        | `vite.config.ts` (vía config de Lovable)                                           | Baja                              | Sobrescribir el preset a `node-server`, `vercel`, `netlify`…                           |
| 4   | Pipeline de deploy                             | `package.json` (`wrangler deploy`, inyección del id KV)                            | Baja                              | Script del host destino                                                                |
| 5   | Formato `_headers`                             | `public/_headers`                                                                  | Baja                              | Netlify lo soporta igual; Vercel usa `vercel.json`                                     |
| 6   | `cf-connecting-ip`                             | `getClientIp()`                                                                    | **Nula**                          | Ya tiene fallback a `x-forwarded-for`                                                  |
| 7   | `assetlinks.json` (APK Android)                | `public/.well-known/`                                                              | Nula                              | Estático; solo importa conservar el dominio si la APK ya está distribuida              |
| 8   | Voz (STUN/TURN)                                | `use-voice-chat.ts`                                                                | Nula (independiente del host)     | Igual de externalizado en cualquier servidor                                           |
| 9   | Atlas / Discord                                | `coupon-server.ts`, `telemetry-server.ts`                                          | Nula                              | Servicios externos al host                                                             |

### 4.2 Lo que NO está acoplado (importante)

- Sin Durable Objects, R2, D1, Queues, cron ni Workers AI.
- Sin APIs propietarias de Cloudflare en el código de negocio (la app usa APIs web estándar: `fetch`, WebRTC, `localStorage`).
- La PWA, el SSR, las server functions y los estáticos son portables tal cual.
- La IP real del cliente ya contempla proxies genéricos (`x-forwarded-for`).

Conclusión: **Cloudflare es un detalle de despliegue, no una dependencia arquitectónica.**

### 4.3 Opciones de destino

| Destino                           | Ventaja                                                     | Riesgo / coste                                 | Veredicto                    |
| --------------------------------- | ----------------------------------------------------------- | ---------------------------------------------- | ---------------------------- |
| **Node en VPS / Render / Fly.io** | WebSocket ampliable, control total, mismo entorno que Atlas | Mantener servidor, backups                     | **Mejor para crecer online** |
| **Vercel**                        | Cero mantenimiento, presets Nitro listos                    | KV/Blob aparte (Upstash), límites de ejecución | Buen plan B                  |
| **Netlify**                       | `_headers` funciona igual, Blobs para storage               | Replataformar la persistencia                  | Buen plan B                  |
| **AWS (Lambda + S3/DynamoDB)**    | Escala empresarial                                          | Más complejidad operativa                      | Solo si hace falta           |

### 4.4 Plan de migración propuesto (cuando se decida)

1. **Fase 0 (hecha):** inventario (este documento).
2. **Fase 1:** extraer un `StorageAdapter` (`get/put/delete/ttl`) con implementación Cloudflare y una de referencia (Redis o SQLite). Sin cambiar comportamiento.
3. **Fase 2:** preset Nitro del destino + variables de entorno (secrets de Discord migran tal cual).
4. **Fase 3:** pipeline de deploy, DNS y verificación de PWA/assetlinks.
5. **Fase 4:** migrar el snapshot JSON de la bóveda al nuevo storage y hacer smoke tests (canje, pago, sala, voz) antes de cambiar el DNS.

**Esfuerzo estimado:** 3-5 días de desarrollo + validación. **No requiere tocar el modo presencial.**

---

## 5. Atractivo para jugadores online

### 5.1 Lo que ya existe (fortalezas)

- Salas por código de 4 letras, QR local (2026-12-14) e invitación por WhatsApp.
- Lobby, reparto sincronizado, debate, votación, resultado y bufón online.
- Chat de voz P2P con silencio, presencia y liberación de micrófono.
- PRO: salas hasta 15; gratis: 6. Reconexión de pestaña, expulsión, traspaso de host.
- Prueba VIP de 1 ronda, upsell post-victoria (2026-12-14) y telemetría de partidas/paywall.

### 5.2 Fricciones detectadas en el código

1. **La voz depende de TURN público** (`openrelay.metered.ca`): en redes móviles restrictivas la conexión puede fallar o tener latencia. Es el mayor freno al "juguemos online" en una fiesta.
2. **No hay chat de texto en la sala**: si el grupo no puede o no quiere hablar, no hay canal alternativo.
3. **No hay indicador de "quién está hablando"** (solo silenciado/conectado).
4. **No hay notificaciones push**: si cierras la pestaña, no te enteras de que empezó la ronda o te toca votar.
5. **Polling de 1,5 s**: suficiente, pero sin WebSocket la sala no puede empujar eventos al instante.
6. **Sin capa de identidad social**: solo nombre; sin avatar, sin historial, sin logros, sin ranking.
7. **Sin matchmaking**: siempre hay que conocer a alguien con el código.
8. **El resultado online no se comparte como imagen** (la tarjeta compartible existe en presencial).
9. **Mínimo 3 jugadores** sin alternativa (bots de relleno no serían deseables en partidas reales, pero sí para probar solo).

### 5.3 Propuestas priorizadas

**A. Quick wins (1-2 días cada uno)**

- Chat de texto rápido con emojis/reacciones en la sala (canal alterno + más vida).
- Indicador de actividad de micrófono (AnalyserNode local) y "X/Y en voz".
- Botón grande "Copiar código" + enlace auto-unirse (la base ya existe con `initialJoinCode`).
- Compartir la tarjeta de resultado online como imagen.
- Sonido/aviso cuando entra un jugador al lobby.

**B. Medio plazo (3-7 días)**

- **TURN propio o de proveedor** (metered, Cloudflare Calls, coturn en el VPS): hace la voz confiable en móvil. Máximo impacto percibido.
- **WebSocket/SSE** en lugar de polling para las salas (en Node es directo; en Cloudflare obligaría a Durable Objects → refuerza el caso de migrar).
- **Notificaciones push** ("te toca votar", "empezó la ronda").
- Revancha instantánea y cambio de categoría sin salir de la sala.
- Perfil local: avatar emoji + historial de victorias + logros simples.
- Espectadores y re-entrada a mitad de ronda sin romper el estado.

**C. Grandes apuestas (semanas)**

- Salas públicas / matchmaking y listado de "salas abiertas".
- Temporadas, ranking y logros persistentes (requiere storage más rico).
- Eventos online programados ("noche de impostores") anunciados por Atlas.
- Modos online exclusivos (ej. ronda relámpago, caos con eventos).

### 5.4 Cómo medir sin engañarnos

- **Ya se mide:** partidas iniciadas/terminadas, paywall, instalaciones PWA, dispositivos, categorías.
- **Falta medir:** salas creadas, uniones por sala, tasa de abandono en lobby, voz unida/fallida, revancha, tiempo entre rondas.
- Propuesta: añadir esos eventos y tomar **2 semanas de línea base** antes de priorizar con datos; sin baseline, las prioridades de arriba son las estructuralmente más seguras (voz confiable > social > ranking).

---

## 6. Próximas decisiones

1. ¿Nos quedamos en Cloudflare a corto plazo y solo dejamos preparado el adaptador de storage, o migramos ya a un servidor Node para habilitar WebSocket y TURN propio?
2. ¿Aprobamos el paquete "quick wins" online (chat texto, hablar, copiar código, compartir resultado)?
3. ¿Invertimos en TURN propio antes de lo social?

> Este documento no modifica código ni configuración. Cuando el CEO quiera, se abre una rama de trabajo por cada decisión aprobada.
