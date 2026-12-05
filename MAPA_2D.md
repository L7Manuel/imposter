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
- ✅ **Prototipo M1 con PixiJS** (decisión tomada): [`mockups/mapa-2d-pixi/index.html`](./mockups/mapa-2d-pixi/index.html). Mapa con Graphics y suelos de tiles CC0 (Kenney Tiny Dungeon), sprites reales de **Broty** (antes "Impi", ex-"Smeall"), colisiones por zonas caminables, interacción con **E** (tareas → pistas; sabotajes → Luces/Comms/Puertas con efectos reales), bots que deambulan. Carga PixiJS v8 desde CDN (licencia MIT).
- ✅ **Personaje definitivo: Broty** (antes "Impi"; bautizado 2026-12-05; arte original creado por el CEO con MiniMax, licencia propia). Los 6 jugadores del prototipo usan sprites reales con transparencia (`mockups/mapa-2d-pixi/assets/colors/`). La colección completa de 15 colores se genera localmente desde el PNG rojo con [`tools/recolor.mjs`](./mockups/mapa-2d-pixi/tools/recolor.mjs) (recoloreo por matiz que preserva carita crema, hoja, ojos y contorno; fondo azul eliminado por keying). La gomita vectorial queda como referencia archivada en el mockup SVG.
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
| Personajes | **Broty** —antes "Impi" (original del CEO, creado con MiniMax — licencia propia): sprites PNG con transparencia en `mockups/mapa-2d-pixi/assets/colors/` (colección de 15 colores generada por `tools/recolor.mjs` desde el PNG rojo). Gomita, droide y ficha quedan como referencia archivada en el mockup SVG. | Propiedad del proyecto | Sin parecido con IP de terceros; un solo arte base da los 15 colores sin re-generar con IA. |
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

## 5. Mecánicas de juego (aprobadas 2026-12-05)

Principio rector: **no es un clon de Among Us**. El mapa no existe para esconder cadáveres, sino para crear
asimetría de información sobre **la palabra secreta**. Reglas acordadas:

1. **Las tareas dan pistas de la palabra.** Completar una tarea revela al jugador una letra, la categoría
   o una pista corta ("se come", "es de los 90"). La tripulación acumula conocimiento; el impostor no
   recibe pistas reales y debe fingir que sí.
2. **El impostor tiene tareas falsas con "tells".** Hacer una tarea inexistente o con tiempos sospechosos
   deja un indicio observable por los demás. Se gana con comportamiento, no con botón de matar.
3. **Sin muertes.** El impostor gana infiltrándose en las discusiones. Los sabotajes afectan la *información*:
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
3. **M2 — Servidor de salas:** Worker `rooms/` con Durable Objects y WebSocket 15 Hz; pruebas de 6–15 jugadores.
4. **M3 — Integración:** tareas, sabotajes, reuniones y votación sobre el mapa; HUD conectado a la sala existente;
   tareas falsas del impostor con tells (mecánica 2) y mini-juegos temáticos (mecánica 5).
5. **M4 — Puerta de producción:** revisión de seguridad (cero secretos), gates verdes (`tsc`, lint, tests, build) y **aprobación explícita del CEO** para desplegar.

---

## 7. Decisiones pendientes

- Renderer definitivo: **PixiJS v8** (decidido; Canvas 2D como plan B).
- Personaje definitivo: **Broty** —antes "Impi", ex-"Smeall"— (sprites reales, 15 colores generados localmente; droide, ficha y gomita quedan archivados como referencia).
- Tamaño de tile (16 px vs 32 px) y escala en móvil.
- ¿Mapa único o 2–3 escenarios rotativos?
- ¿Cómo representar las tareas ya existentes (estaciones físicas vs lista lateral)?
- ¿Los sabotajes se activan solo desde estaciones del impostor o también desde un panel?
