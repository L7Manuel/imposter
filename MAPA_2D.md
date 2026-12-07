# 🗺️ Mapa 2D — Plan técnico y mockup de concepto (F2)

> **Regla de oro:** el mapa 2D **no forma parte de producción** hasta el hito M4. El mockup y este documento viven en `mockups/`, fuera de `src/` y `public/`, que es lo único que empaqueta el build de Vite/TanStack Start. Excepción controlada: desde el 2026-12-05 hay un **entorno de prueba aislado** (servidor `imposter-rooms` + cliente `imposter-map-test`) aprobado por el CEO; no se enlaza desde el juego ni sustituye la Sala Online.

---

## 1. Estado actual (2026-12-05)

- ✅ Mockup interactivo de concepto: [`mockups/mapa-2d/index.html`](./mockups/mapa-2d/index.html).
  - Vista superior de una sala para hasta 15 jugadores.
  - Habitaciones: Cafetería, Enfermería, Reactor, Eléctrica, Comunicaciones, Almacén, Laboratorio y Sala de Reuniones.
  - Capas activables: estaciones de sabotaje (luces, comunicaciones, puertas), puntos de tarea y rejilla.
  - Jugador 1 se mueve con las flechas; clic en el mapa lo teletransporta (solo para validar lectura del layout).
  - Personajes originales con selector en vivo: droide ciber, gomita y ficha/ticket (sin cápsula + visor oval + mochila).
- ✅ **Prototipo M1 con PixiJS** (decisión tomada): [`mockups/mapa-2d-pixi/index.html`](./mockups/mapa-2d-pixi/index.html). Mapa con Graphics y suelos de tiles CC0 (Kenney Tiny Dungeon), sprites reales de **Broty** (antes "Impi", ex-"Smeall"), colisiones por zonas caminables, interacción con **E** (tareas → pistas; sabotajes → Luces/Comms/Puertas con efectos reales), bots que deambulan. Carga PixiJS v8 desde CDN (licencia MIT).
- ✅ **Personaje definitivo: Broty** (antes "Impi"; bautizado 2026-12-05; arte original creado por el CEO con MiniMax, licencia propia). Los 6 jugadores del prototipo usan sprites reales con transparencia (`mockups/mapa-2d-pixi/assets/colors/`). La colección completa de 15 colores se genera localmente desde el PNG rojo con [`tools/recolor.mjs`](./mockups/mapa-2d-pixi/tools/recolor.mjs) (recoloreo por matiz que preserva carita crema, hoja, ojos y contorno; fondo azul eliminado por keying). La gomita vectorial queda como referencia archivada en el mockup SVG.
- ✅ **M2 completado (2026-12-05): servidor de salas + cliente de red.** Worker `rooms/` con Durable Objects (`RoomDO`), WebSocket JSON a **20 Hz**, join/leave/snap/ping/pong, saneamiento de nombre/color, 15 jugadores máx. y anti-trampas server-side (clamp de velocidad 260 px/s, teleport de join ≤350 px, zona caminable). Cliente [`mockups/mapa-2d-pixi/net.html`](./mockups/mapa-2d-pixi/net.html): 2–15 Brotys sincronizados con predicción local + interpolación (100 ms), reconexión automática sin duplicados y código de sala validado. Verificado en local y en el entorno de prueba (2–3 pestañas, load-test de 15 clientes y movimiento remoto con 42 ms de ping). **Producción intacta:** solo existe el entorno de prueba aislado de §1.1.
- ✅ Plan de assets gratuitos y arquitectura (este documento).
- ❌ Nada del mapa 2D está integrado en la app ni enlazado desde el juego. El entorno de prueba es independiente y no aparece en la PWA.

### Cómo abrir el mockup

- Doble clic en `mockups/mapa-2d/index.html` o `mockups/mapa-2d-pixi/index.html` (funcionan con `file://`), o
- `npx serve mockups/mapa-2d` / `npx serve mockups/mapa-2d-pixi` y abrir el puerto indicado.
- El prototipo PixiJS necesita internet la primera vez (descarga PixiJS del CDN).
- **Cliente de red M2 (`net.html`)**: primero `cd rooms && npm run dev` (Worker en `ws://localhost:8788`), luego sirve la carpeta (`npx serve mockups/mapa-2d-pixi`) y abre `http://localhost:3000/net.html?room=CODIGO` en **2+ pestañas** (mismo `room`, distinto `name`/`color`). Se recomienda HTTP en lugar de `file://` porque el WebSocket y los assets necesitan un origen HTTP.

### Entorno de prueba desplegado (2026-12-05)

Autorizado explícitamente por el CEO para validar M2 en dispositivos reales. Es **infraestructura de prueba separada**, no producción:

- **Servidor:** `https://imposter-rooms.manu-07games.workers.dev` (`/health` para diagnóstico; WebSocket en `/ws?room=CODIGO`).
- **Cliente:** `https://imposter-map-test.manu-07games.workers.dev/net.html?room=CODIGO` — abrir en 2+ pestañas o dispositivos con el mismo `room` y distinto `name`/`color`.
- **Despliegue:** `cd rooms && npm run deploy` (servidor) y `cd rooms && npm run deploy:client` (cliente estático con wrangler 4 y `rooms/client-test.wrangler.jsonc`).
- **Aislamiento:** no hay enlaces desde la app, no toca `src/` ni `public/` y `npm run deploy` de la app no lo publica. El build de producción sigue sin incluir `mockups/` ni `rooms/`.
- **Plan gratuito:** el Durable Object usa migración **SQLite** (`new_sqlite_classes`); la migración clásica `new_classes` exige plan pago.

### Contrato de no despliegue

1. No importar nada de `mockups/` desde `src/`.
2. No copiar el mockup a `public/` (public sí se publica).
3. Antes de cada deploy verificar que `.output/public` no contiene `mockups/` ni `rooms/` (el build actual no los incluye). El entorno de prueba se despliega aparte desde `rooms/` y nunca entra al bundle de la app.
4. La información del mapa 2D (este archivo, `ROADMAP_MEJORAS.md`, `PENDIENTES.md`) es documentación de repositorio; no entra al bundle.

---

## 2. Arquitectura prevista (F2)

| Pieza               | Propuesta                                                                                                                                                   |
| :------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Servidor de partida | Worker separado `rooms/` con **Durable Objects** (una instancia por sala).                                                                                  |
| Transporte          | WebSocket a **20 Hz** con snapshots + eventos discretos (tarea completada, sabotaje, reunión, voto).                                                        |
| Autoridad           | El servidor decide posiciones válidas, tareas, sabotajes y votos; el cliente solo predice su propio movimiento.                                             |
| Seguridad           | Reutilizar el modelo actual: el rol y la palabra nunca salen completos para todos; índices de impostores y bufón permanecen server-side hasta el resultado. |
| Cliente             | **PixiJS v8** (decidido 2026-12-05); HUD reutiliza la estética actual (Bungee/Space Grotesk, paleta cyber-arcade).                                          |
| Tareas existentes   | Las tareas de sala ya implementadas (medidor, 3 tareas con PRO) se mapean a estaciones físicas del mapa.                                                    |
| Sabotajes           | Luces, comunicaciones y puertas (ya definidos) se activan desde estaciones del impostor.                                                                    |
| Reunión             | Mesa en Sala de Reuniones + botón REUNIÓN del HUD.                                                                                                          |

> El mapa 2D **no reemplaza** el modo presencial (pass & play); es una vista nueva de la Sala Online.

---

## 3. Assets gratuitos (licencias y fuentes)

| Recurso                     | Fuente                                                                                                                                                                                                                                                                                                           | Licencia               | Uso previsto                                                                                |
| :-------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------- | :------------------------------------------------------------------------------------------ |
| Tiles top-down (MVP)        | [Kenney.nl](https://kenney.nl) — Tiny Town / Tiny Dungeon / Roguelike RPG                                                                                                                                                                                                                                        | **CC0**                | Suelo, paredes, props.                                                                      |
| Tiles alternativos          | [OpenGameArt.org](https://opengameart.org) filtrando **CC0**                                                                                                                                                                                                                                                     | CC0                    | Variantes de mobiliario y decoración.                                                       |
| Packs gratuitos con crédito | [itch.io](https://itch.io) — p. ej. LimeZu _Modern Interiors_ (versión free)                                                                                                                                                                                                                                     | Gratis con atribución  | Sustituto si se quiere estilo interior moderno.                                             |
| Personajes                  | **Broty** —antes "Impi" (original del CEO, creado con MiniMax — licencia propia): sprites PNG con transparencia en `mockups/mapa-2d-pixi/assets/colors/` (colección de 15 colores generada por `tools/recolor.mjs` desde el PNG rojo). Gomita, droide y ficha quedan como referencia archivada en el mockup SVG. | Propiedad del proyecto | Sin parecido con IP de terceros; un solo arte base da los 15 colores sin re-generar con IA. |
| Editor de píxel             | [Pixelorama](https://orama-interactive.itch.io/pixelorama), LibreSprite o Piskel                                                                                                                                                                                                                                 | Gratis / open source   | Retoque de tiles y frames.                                                                  |
| Editor de mapas             | [Tiled](https://mapeditor.org)                                                                                                                                                                                                                                                                                   | Gratis (GPL)           | Exportar JSON de capas para el renderer.                                                    |
| Audio                       | Kenney Audio (CC0), Freesound filtrando CC0                                                                                                                                                                                                                                                                      | CC0                    | Pasos, tareas, sabotaje, reunión.                                                           |
| UI                          | Lucide (ya en la app)                                                                                                                                                                                                                                                                                            | ISC                    | Iconografía del HUD.                                                                        |

### Higiene de licencias

- Priorizar **CC0** para no depender de atribuciones.
- Llevar un `LICENSE-ASSETS.md` con pack, autor, licencia y enlace cuando se incorporen assets reales.
- Nada de assets con IP ajena.
- IA solo para conceptos/fondos; no para frames de animación (inconsistencia entre cuadros).

---

## 4. Renderer (decisión tomada: PixiJS)

**Decisión (2026-12-05): PixiJS v8** (MIT). Rinde a 60/120 FPS con WebGL y permite sprites/atlas/tinte cuando el mapa crezca. Canvas 2D queda como plan B si el bundle o la mantenibilidad lo exigen; Phaser descartado por pesado para un mapa de salas.

Candidatos considerados:

| Opción               | Pros                                                            | Contras                                       |
| :------------------- | :-------------------------------------------------------------- | :-------------------------------------------- |
| **PixiJS (MIT)**     | WebGL rápido, sprites/atlas, tint, animación; comunidad grande. | Dependencia nueva (~100 KB gzip según build). |
| **Canvas 2D nativo** | Cero dependencias, control total, liviano.                      | Culling, atlas y animación manuales.          |
| **Phaser (MIT)**     | Motor completo (física, escenas, input).                        | Pesado para un mapa de salas simple.          |

Recomendación preliminar: **PixiJS** si el mapa crece (15 jugadores + tareas + efectos) y **Canvas 2D** si se busca el bundle mínimo. Decidir tras el prototipo M1.

---

## 5. Mecánicas de juego (aprobadas 2026-12-05)

Principio rector: **es una experiencia original de deducción social**. El mapa no existe para replicar dinámicas ajenas, sino para crear
asimetría de información sobre **la palabra secreta**. Reglas acordadas:

1. **Las tareas dan pistas de la palabra.** Completar una tarea revela al jugador una letra, la categoría
   o una pista corta ("se come", "es de los 90"). La tripulación acumula conocimiento; el impostor no
   recibe pistas reales y debe fingir que sí.
2. **El impostor tiene tareas falsas con "tells".** Hacer una tarea inexistente o con tiempos sospechosos
   deja un indicio observable por los demás. Se gana con comportamiento, no con botón de matar.
3. **Sin muertes.** El impostor gana infiltrándose en las discusiones. Los sabotajes afectan la _información_:
   - **Luces**: nadie ve las pistas nuevas (oscuridad con visibilidad reducida).
   - **Comunicaciones**: las pistas llegan distorsionadas.
   - **Puertas**: bloquea el movimiento del grupo (y congela el caos de los bots).
4. **Conexión con los roles existentes de la app** (Jester quiere ser votado y puede sabotearse a sí mismo
   con tareas mal hechas; el Decoy distrae). Herencia del juego de palabras, no del de supervivencia.
5. **Mini-juegos temáticos por categoría** (idea a desarrollar en M3): una tarea de "Comida" pregunta algo
   rápido de comida; fallar delata desconocimiento de la categoría.

Estado en el prototipo M1: los puntos 1 y 3 son jugables (tareas → pista en toast; sabotajes Luces/Comms/Puertas con efectos reales) y el punto 2 está demostrado con bots: **J6 es siempre el impostor** — se acerca a una tarea, finge 3 s con un marcador rojo parpadeante ("tell") y, si el jugador lo pillas cerca y pulsa E, queda revelado con anillo rojo. Los puntos 4 y 5 quedan para M3.

---

## 6. Hitos

1. **M0 — Concepto (hecho):** mockup estático/interactivo local, sin build.
2. **M1 — Prototipo local (hecho):** PixiJS v8 + sprites reales de Broty + suelos con tiles CC0
   (Kenney Tiny Dungeon, ver `assets/tiles/KENNEY-TINY-DUNGEON-LICENSE.txt`) + colisiones por unión de
   rectángulos + interacción con **E** (tareas → pistas; sabotajes → efectos) + bots que deambulan.
   Solo en `mockups/mapa-2d-pixi/`; hook de depuración `window.__pos()`.
3. **M2 — Servidor de salas + cliente de red (hecho 2026-12-05):** Worker `rooms/` con Durable Objects y WebSocket 20 Hz; probado con 6–15 jugadores y cliente visual `net.html` en 2–3 pestañas. Desplegado **solo como entorno de prueba aislado** (§1.1), no enlazado desde el juego.
4. **M3 — Integración:** tareas, sabotajes, reuniones y votación sobre el mapa; HUD conectado a la sala existente;
   tareas falsas del impostor con tells (mecánica 2) y mini-juegos temáticos (mecánica 5).
5. **M4 — Puerta de producción:** revisión de seguridad (cero secretos), gates verdes (`tsc`, lint, tests, build), integración del mapa en la vista de Sala Online y **aprobación explícita del CEO** para publicar. Incluye decidir si el cliente de prueba se retira o queda como demo.

---

## 6.B Diseño técnico M2 — Servidor de salas (aprobado por el CEO 2026-12-05)

### A. Decisiones estructurales

| Decisión                | Propuesta                                                                                                                     | Alternativa descartada                 | Por qué                                                                                                                                                                     |
| :---------------------- | :---------------------------------------------------------------------------------------------------------------------------- | :------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ubicación del servidor  | **Worker separado `rooms/`** con su propio `wrangler.toml` (`imposter-rooms`), en el mismo repo                               | Meter el DO en el Worker de producción | Aísla la F2 del deploy de la app: `npm run deploy` no toca salas y el despliegue de salas es independiente (hoy solo entorno de prueba). Escalado y límites independientes. |
| Transporte              | **WebSocket** con mensajes JSON                                                                                               | WebRTC / SSE / polling                 | Bidireccional, baja latencia, soportado nativo por Durable Objects (incl. hibernación). JSON es trivial de depurar; el volumen por snapshot es ridículamente pequeño.       |
| Tick de servidor        | **20 Hz** (snapshot a todos) — aprobado CEO                                                                                   | 15 Hz / eventos puros                  | Estándar del género con margen; 15 jugadores × ~40 B ≈ 12 KB/s por cliente. Se sube/baja con una constante.                                                                 |
| Autoridad de movimiento | **Cliente autoritativo con clamp server-side**: el cliente manda posición; el servidor valida velocidad máx. y zona caminable | Simulación completa en servidor        | La simulación server-side duplica coste y latencia por poco beneficio en un juego de fiesta. El clamp detecta teleport/hack básico.                                         |
| Estado de sala          | **En memoria del DO**; sin persistencia en M2                                                                                 | KV por movimiento                      | KV es lento y caro para 15 Hz. El DO es la unidad de estado; persistir resultados llegará en M3/M4.                                                                         |
| Tique de join           | **Ticket firmado (HMAC)** emitido por la app principal                                                                        | Sin auth en M2 → auth después          | M2 funciona sin la app (cliente mock), pero el protocolo ya define `hello{ticket}` para que M3 conecte la validación PRO/rol sin romper nada.                               |

### B. Estructura de archivos (todo dentro de `rooms/`, fuera de `src/` y `public/`)

```
rooms/
├── wrangler.toml            # name: imposter-rooms, DO binding ROOM, migración SQLite
├── package.json             # scripts: dev / deploy / deploy:client / test:load
├── client-test.wrangler.jsonc  # cliente estático de prueba (imposter-map-test)
├── README.md                # endpoints, desarrollo local y despliegue de prueba
├── src/
│   ├── index.ts             # fetch handler: POST /room (crea/obtiene sala), GET /ws?room=XXXX (upgrade)
│   ├── room-do.ts           # Durable Object: estado de sala, tick 20 Hz, validaciones
│   ├── protocol.ts          # Tipos de mensajes (C→S y S→C), versionado "v1"
│   └── map.ts               # Zonas caminables + spawns: FUENTE ÚNICA, misma geometría que el mockup
└── test/
    └── load-test.mjs        # 15 clientes ws simultáneos, métricas de jitter/perdida
```

En desarrollo: `cd rooms && npm run dev` → `ws://localhost:8788/ws?room=XXXX`.
Cliente de prueba: `mockups/mapa-2d-pixi/net.html` (implementado en M2; sincroniza de 2 a 15 Brotys). En local es 100 % local; el entorno de prueba desplegado se describe en §1.1.

### C. Protocolo v1 (JSON, un frame = un mensaje)

**Cliente → servidor**

| Mensaje | Campos                                      | Notas                                                    |
| :------ | :------------------------------------------ | :------------------------------------------------------- |
| `hello` | `proto`, `room`, `name`, `color`, `ticket?` | Ticket opcional en M2; obligatorio en M3.                |
| `move`  | `seq`, `x`, `y`                             | Posición ya predicha por el cliente; el servidor clampa. |
| `ping`  | `t`                                         | Medición de latencia.                                    |

**Servidor → cliente**

| Mensaje          | Campos                            | Frecuencia                                      |
| :--------------- | :-------------------------------- | :---------------------------------------------- |
| `welcome`        | `selfId`, `players[]`, `tickRate` | Al conectar                                     |
| `snap`           | `tick`, `players: [{id,x,y}]`     | 20 Hz                                           |
| `join` / `leave` | `player` / `id`                   | Discreto                                        |
| `pong`           | `t`                               | Respuesta a ping                                |
| `kick`           | `reason`                          | Teleport detectado, sala llena, ticket inválido |

### D. Máquina de estados de la sala (Durable Object)

```
vacio ──join──> lobby ──start (M3)──> playing ──end──> results ─┐
  ^            │ kick/leave (host, M3)                            │
  └────────────└────────────── todos salen ──> destroy (5 min) <─┘
```

- M2 solo implementa `vacio → lobby`: entrar, moverse, salir. No hay persistencia ni alarma en M2: al quedar vacía se detiene el tick y el Durable Object se evicta solo (la destrucción con `ctx.storage.deleteAll` + alarm queda para M3, cuando se persistan resultados).
- El tick 20 Hz corre solo con ≥1 conexión; con 0 conexiones el DO queda libre (sin facturación de CPU).

### E. Validaciones server-side (anti-trampas)

1. **Velocidad como envolvente (clamp, no kick)**: cada `move` tiene un presupuesto `MAX_SPEED_PX_S × Δt_server`; si la distancia lo excede, la posición se **clampa hacia el objetivo** (rubber-band). La velocidad efectiva jamás supera 260 px/s en tiempo de servidor, y no se expulsa a clientes con ráfagas de red ni timers comprimidos de móviles (lección de la primera prueba de carga: los kicks por velocidad castigaban falsos positivos).
2. **Primer move tras el join**: exento de chequeo de velocidad pero acotado a `JOIN_RADIUS_PX = 350` del spawn (anti-teleport de bienvenida).
3. **Zona caminable**: `canStand(x,y)` contra `rooms/src/map.ts` (misma unión de rectángulos que el mockup); posición inválida → se conserva la última válida.
4. **Rate limit**: máx. un `move` procesado cada 10 ms por cliente (los más rápidos se ignoran; el presupuesto de velocidad sigue aplicando).
5. **Capacidad**: 15 jugadores; el 16º recibe `kick{sala llena}`. El `kick` por velocidad queda descartado en M2; se reevaluará si aparecen cheats que el clamp no neutralice.
6. **Identidad**: `name`/`color` saneados (longitud, charset); colores solo de la paleta de 15 de Broty.

### F. Cliente: predicción e interpolación

- **Self** (diseño): movimiento local a 60 fps (igual que M1); se envía `move` a ~20 Hz; el snapshot del servidor se usa solo para corregir deriva (`|server - self| > 24 px` → snap suave).
- **Otros**: buffer de 2 snapshots (~130 ms de retardo de render) + interpolación lineal; sin extrapolación (si falta dato, se congela el último frame).
- **Estado en `net.html` (M2)**: predicción local del self, envío de `move` a 20 Hz e interpolación con retardo de 100 ms ya funcionan. La corrección de deriva del self (>24 px → snap suave) y el buffer de 2 snapshots se afinan en M3 al integrar el cliente real.
- Esto es lo que evita que los Broty ajenos "den saltos" con latencia media de móvil.

### G. Plan de pruebas de aceptación de M2

1. **Funcional**: 2 pestañas del navegador se ven mutuamente moverse sin saltos; join/leave limpio; reconexión automática vuelve a entrar con id nuevo y sin Brotys duplicados.
2. **Carga**: `test/load-test.mjs` con 15 clientes durante 60 s → 0 kicks espurios, jitter p95 < 100 ms en local.
3. **Anti-trampa**: cliente que teleporta → su posición queda clampa a la envolvente de 260 px/s (verificado: +1000 px/100 ms avanza 26 px); teleport de join acotado a 350 px del spawn.
4. **Gates**: `tsc`/`lint`/`tests` de la app en verde (M2 no toca `src/`), build sin `rooms/` en `.output/public`.
5. **Coste**: estimación de límites del plan gratuito de Workers con 1 DO activo 24 h (documentada, no bloqueante).

**Resultados (2026-12-05):**

- Funcional ✅: 3 pestañas con join/leave limpio y movimiento sincronizado (la pestaña observadora ve la posición final exacta).
- Carga ✅: 15 clientes × 60 s → 17 985/18 000 snaps (99,9 %), jitter p95 63 ms, ping p95 4 ms, 0 kicks, 0 errores.
- Anti-trampa ✅: teleport de +1000 px/100 ms avanza solo 26 px; el teleport de join se acota a 350 px.
- Reconexión ✅: se cortó el worker y se reinició; el cliente limpió remotos/selfId, mostró "desconectado" y reingresó solo, con un único Broty remoto (sin duplicados).
- Gates ✅: `tsc` de la app y de `rooms/` limpios, 22/22 tests, lint 0 errores (1 warning preexistente en `index.tsx:676`), build con 0 secretos y sin `mockups/` ni `rooms/` en `.output/public`.
- Entorno de prueba ✅: 2 pestañas contra `wss://imposter-rooms.manu-07games.workers.dev` sincronizadas; `Uno` se movió 260 → 487 px y la otra pestaña vio la posición exacta (ping 42 ms, 0 errores de consola). `/health` responde `ok`.
- Coste: el entorno de prueba corre en el **plan gratuito** con Durable Objects SQLite; la estimación para producción se hará antes de M4.

### H. Decisiones del CEO (2026-12-05)

1. ✅ **Worker separado aprobado** (`imposter-rooms`, aislado del deploy de la app).
2. ✅ **Tick 20 Hz**.
3. ✅ **En M3 el mapa 2D reemplaza la vista actual de la sala online** — por eso el cliente del mapa debe quedar pulido y atractivo desde M2/M3.
4. ✅ **Personaje: Broty, nombre definitivo.**
5. ⏳ Mapa: se empieza con el mapa único de 8 habitaciones; el formato `map.json` (mapas rotativos/escenarios) se decide más adelante sin bloquear M2.

---

- Renderer definitivo: **PixiJS v8** (decidido; Canvas 2D como plan B).
- Personaje definitivo: **Broty** —antes "Impi", ex-"Smeall"— (sprites reales, 15 colores generados localmente; droide, ficha y gomita quedan archivados como referencia).
- Tamaño de tile (16 px vs 32 px) y escala en móvil.
- ¿Mapa único o 2–3 escenarios rotativos?
- ¿Cómo representar las tareas ya existentes (estaciones físicas vs lista lateral)?
- ¿Los sabotajes se activan solo desde estaciones del impostor o también desde un panel?
