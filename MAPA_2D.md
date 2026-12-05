# 🗺️ Mapa 2D — Plan técnico y mockup de concepto (F2)

> **Regla de oro:** todo lo descrito aquí es **concepto interno**. Ni el mockup ni este documento se despliegan a producción. El mockup vive en `mockups/`, fuera de `src/` y `public/`; el build de Vite/TanStack Start solo empaqueta esas dos carpetas, por lo que Cloudflare nunca lo recibe.

---

## 1. Estado actual (2026-12-05)

- ✅ Mockup interactivo de concepto: [`mockups/mapa-2d/index.html`](./mockups/mapa-2d/index.html).
  - Vista superior de una sala para hasta 15 jugadores.
  - Habitaciones: Cafetería, Enfermería, Reactor, Eléctrica, Comunicaciones, Almacén, Laboratorio y Sala de Reuniones.
  - Capas activables: estaciones de sabotaje (luces, comunicaciones, puertas), puntos de tarea y rejilla.
  - Jugador 1 se mueve con las flechas; clic en el mapa lo teletransporta (solo para validar lectura del layout).
  - Personajes originales con selector en vivo: droide ciber, gomita y ficha/ticket (sin cápsula + visor oval + mochila).
- ✅ **Prototipo M1 con PixiJS** (decisión tomada): [`mockups/mapa-2d-pixi/index.html`](./mockups/mapa-2d-pixi/index.html). Mapa completo dibujado con Graphics, personajes gomita animados (flotación, pulso de anillo propio, parpadeo implícito), tareas y sabotajes con pulso, movimiento con flechas/WASD. Carga PixiJS v8 desde CDN (licencia MIT).
- ✅ **Personaje elegido: gomita** (pulida: brillo, sonrisa, orejitas, parpadeo y flotación).
- ✅ Plan de assets gratuitos y arquitectura (este documento).
- ❌ Nada del mapa 2D está integrado en la app ni publicado.

### Cómo abrir el mockup

- Doble clic en `mockups/mapa-2d/index.html` o `mockups/mapa-2d-pixi/index.html` (funcionan con `file://`), o
- `npx serve mockups/mapa-2d` / `npx serve mockups/mapa-2d-pixi` y abrir el puerto indicado.
- El prototipo PixiJS necesita internet la primera vez (descarga PixiJS del CDN).

### Contrato de no despliegue

1. No importar nada de `mockups/` desde `src/`.
2. No copiar el mockup a `public/` (public sí se publica).
3. Antes de cada deploy verificar que `.output/public` no contiene `mockups/` (el build actual no lo incluye).
4. La información del mapa 2D (este archivo, `ROADMAP_MEJORAS.md`, `PENDIENTES.md`) es documentación de repositorio; no entra al bundle.

---

## 2. Arquitectura prevista (F2)

| Pieza | Propuesta |
| :--- | :--- |
| Servidor de partida | Worker separado `rooms/` con **Durable Objects** (una instancia por sala). |
| Transporte | WebSocket a **15 Hz** con snapshots + eventos discretos (tarea completada, sabotaje, reunión, voto). |
| Autoridad | El servidor decide posiciones válidas, tareas, sabotajes y votos; el cliente solo predice su propio movimiento. |
| Seguridad | Reutilizar el modelo actual: el rol y la palabra nunca salen completos para todos; índices de impostores y bufón permanecen server-side hasta el resultado. |
| Cliente | **PixiJS v8** (decidido 2026-12-05); HUD reutiliza la estética actual (Bungee/Space Grotesk, paleta cyber-arcade). |
| Tareas existentes | Las tareas de sala ya implementadas (medidor, 3 tareas con PRO) se mapean a estaciones físicas del mapa. |
| Sabotajes | Luces, comunicaciones y puertas (ya definidos) se activan desde estaciones del impostor. |
| Reunión | Mesa en Sala de Reuniones + botón REUNIÓN del HUD. |

> El mapa 2D **no reemplaza** el modo presencial (pass & play); es una vista nueva de la Sala Online.

---

## 3. Assets gratuitos (licencias y fuentes)

| Recurso | Fuente | Licencia | Uso previsto |
| :--- | :--- | :--- | :--- |
| Tiles top-down (MVP) | [Kenney.nl](https://kenney.nl) — Tiny Town / Tiny Dungeon / Roguelike RPG | **CC0** | Suelo, paredes, props. |
| Tiles alternativos | [OpenGameArt.org](https://opengameart.org) filtrando **CC0** | CC0 | Variantes de mobiliario y decoración. |
| Packs gratuitos con crédito | [itch.io](https://itch.io) — p. ej. LimeZu *Modern Interiors* (versión free) | Gratis con atribución | Sustituto si se quiere estilo interior moderno. |
| Personajes | **Gomita elegida** (brillo, sonrisa, orejitas, parpadeo, flotación); droide y ficha quedan como referencia archivada en el mockup SVG | Propiedad del proyecto | Silueta original sin visor oval ni mochila; evita el parecido con IP de terceros y permite 15 colores con un solo sprite. |
| Editor de píxel | [Pixelorama](https://orama-interactive.itch.io/pixelorama), LibreSprite o Piskel | Gratis / open source | Retoque de tiles y frames. |
| Editor de mapas | [Tiled](https://mapeditor.org) | Gratis (GPL) | Exportar JSON de capas para el renderer. |
| Audio | Kenney Audio (CC0), Freesound filtrando CC0 | CC0 | Pasos, tareas, sabotaje, reunión. |
| UI | Lucide (ya en la app) | ISC | Iconografía del HUD. |

### Higiene de licencias

- Priorizar **CC0** para no depender de atribuciones.
- Llevar un `LICENSE-ASSETS.md` con pack, autor, licencia y enlace cuando se incorporen assets reales.
- Nada de sprites de *Among Us* ni de *The Spriters Resource* con IP ajena.
- IA solo para conceptos/fondos; no para frames de animación (inconsistencia entre cuadros).

---

## 4. Renderer (decisión tomada: PixiJS)

**Decisión (2026-12-05): PixiJS v8** (MIT). Rinde a 60/120 FPS con WebGL y permite sprites/atlas/tinte cuando el mapa crezca. Canvas 2D queda como plan B si el bundle o la mantenibilidad lo exigen; Phaser descartado por pesado para un mapa de salas.

Candidatos considerados:

| Opción | Pros | Contras |
| :--- | :--- | :--- |
| **PixiJS (MIT)** | WebGL rápido, sprites/atlas, tint, animación; comunidad grande. | Dependencia nueva (~100 KB gzip según build). |
| **Canvas 2D nativo** | Cero dependencias, control total, liviano. | Culling, atlas y animación manuales. |
| **Phaser (MIT)** | Motor completo (física, escenas, input). | Pesado para un mapa de salas simple. |

Recomendación preliminar: **PixiJS** si el mapa crece (15 jugadores + tareas + efectos) y **Canvas 2D** si se busca el bundle mínimo. Decidir tras el prototipo M1.

---

## 5. Hitos

1. **M0 — Concepto (hecho):** mockup estático/interactivo local, sin build.
2. **M1 — Prototipo local (hecho):** PixiJS v8 + gomita animada, solo en `mockups/mapa-2d-pixi/`; próximos pasos: tiles CC0 y colisiones por habitación.
3. **M2 — Servidor de salas:** Worker `rooms/` con Durable Objects y WebSocket 15 Hz; pruebas de 6–15 jugadores.
4. **M3 — Integración:** tareas, sabotajes, reuniones y votación sobre el mapa; HUD conectado a la sala existente.
5. **M4 — Puerta de producción:** revisión de seguridad (cero secretos), gates verdes (`tsc`, lint, tests, build) y **aprobación explícita del CEO** para desplegar.

---

## 6. Decisiones pendientes

- Renderer definitivo: **PixiJS v8** (decidido; Canvas 2D como plan B).
- Estilo de personaje definitivo: **gomita** (droide y ficha quedan archivados como referencia).
- Tamaño de tile (16 px vs 32 px) y escala en móvil.
- ¿Mapa único o 2–3 escenarios rotativos?
- ¿Cómo representar las tareas ya existentes (estaciones físicas vs lista lateral)?
- ¿Los sabotajes se activan solo desde estaciones del impostor o también desde un panel?
