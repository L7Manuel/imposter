# 🚀 Roadmap de Mejoras y Estado del Producto — Imposter (v2.1.0)

Este documento resume el estado actual de todas las funciones implementadas en **Imposter (`v2.1.0`)** y cómo se estructura la experiencia entre **🟢 Normal (Gratis)** y **👑 Party Pass PRO (Pago)**.

---

## 📊 1. Matriz Completa de Funciones Implementadas (`v2.1.0`)

| Función / Característica                                                  |          Nivel           | Estado en Producción |
| :------------------------------------------------------------------------ | :----------------------: | :------------------: |
| **Wizard de Configuración en 3 Pasos (Jugadores / Reglas / Categorías)**  |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **Salas Presenciales de 3 a 6 Jugadores**                                 |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **Salas Grandes de 7 a 15 Jugadores**                                     |    👑 **PRO (Pago)**     |    ✅ **Activo**     |
| **Prueba Gratuita VIP de 1 Ronda Completa**                               |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **Salas Online Multijugador en Tiempo Real (Código 4 Letras)**            |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **Tarjeta Roja Garantizada del Impostor en Escáner**                      |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **Pista Camaleón (Palabra Señuelo para el Impostor)**                     |    👑 **PRO (Pago)**     |    ✅ **Activo**     |
| **Minijuego de Última Oportunidad (5 Palabras en Botones)**               |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **3 Categorías Esenciales (150 palabras)**                                |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **Categoría Criollo VE (50 palabras venezolanas)**                        |    👑 **PRO (Pago)**     |    ✅ **Activo**     |
| **8 Categorías Premium PRO (+400 palabras)**                              |    👑 **PRO (Pago)**     |    ✅ **Activo**     |
| **Generador de Lotes de Cupones VIP desde /ceo (48h a 7 días)**           |     🛡️ **Admin CEO**     |    ✅ **Activo**     |
| **Rol Especial: El Bufón**                                                |    👑 **PRO (Pago)**     |    ✅ **Activo**     |
| **Eventos Relámpago de Ronda y Ruleta de Retos**                          |    👑 **PRO (Pago)**     |    ✅ **Activo**     |
| **Categorías Oficiales por Actualización (sin creador de listas)**        |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **Aviso de Nueva Versión PWA + Modal de Novedades**                       |  🟢 **Normal (Gratis)**  |    ✅ **Activo**     |
| **Franja de Patrocinio Sutil (oculta para PRO)**                          |  🛡️ **Infraestructura**  |    ✅ **Activo**     |
| **Desbloqueo Provisional Instantáneo al Reportar Pago**                   |  🟢 **Conversión VIP**   |    ✅ **Activo**     |
| **Auto-Entrega de Pase Fundador (`#001`–`#100`) + 5 Pases Invitado**      |   👑 **Fundador VIP**    |    ✅ **Activo**     |
| **Ventana de la Corona en 2 Pestañas (`Planes VIP` \| `Canjear Código`)** |     🟢 **UX Móvil**      |    ✅ **Activo**     |
| **Memoria Permanente en Cloudflare KV (`IMPOSTER_KV`)**                   |  🛡️ **Infraestructura**  |    ✅ **Activo**     |
| **Panel Ejecutivo `/ceo` Cero-Parpadeo + Generador Llave CEO**            |     🛡️ **Admin CEO**     |    ✅ **Activo**     |
| **Cabecera Móvil en Dos Filas (sin recorte en 360 px)**                   |     🛡️ **UX Móvil**      |    ✅ **Activo**     |
| **Modales Bajo Demanda (`React.lazy`) + Cronómetro Aislado**              |    🛡️ **Rendimiento**    |    ✅ **Activo**     |
| **Fuentes Autoalojadas + Precache Workbox (~30 assets)**                  | 🛡️ **Rendimiento / PWA** |    ✅ **Activo**     |
| **Modo Rendimiento (sin blur) y Respeto a `reduced-motion`**              |    🛡️ **Rendimiento**    |    ✅ **Activo**     |

---

## 🏆 2. Hitos Completados (`v2.0.0` → `v2.1.0`)

### ✅ Bloque A: Jugabilidad y Mecánicas de Fiesta

1. **Tarjeta Roja Garantizada + Pista Camaleón**: El impostor siempre identifica claramente su rol con la tarjeta roja y, si la Pista Camaleón está activa, recibe una palabra señuelo para camuflarse en el debate.
2. **Minijuego de 5 Opciones para el Impostor Descubierto**: Cuando el grupo atrapa al impostor, este puede robar la victoria eligiendo la palabra secreta correcta entre 5 opciones táctiles de la misma categoría.
3. **Salas Online Multijugador (`OnlineRoomModal.tsx` & `room-server.ts`)**: Permite jugar a distancia sincronizando fases, cartas individuales y votaciones en tiempo real.
4. **Ruleta de Retos de Fiesta**: Penitencias familiares al finalizar cada partida, disponibles también en modo PRO.

### ✅ Bloque B: Monetización sin Fricción y Bóveda Permanente

5. **Prueba Gratuita VIP de 1 Ronda**: Cualquier grupo puede probar todas las funciones PRO durante 1 partida completa con 1 toque.
6. **Acceso Provisional Instantáneo + Auto-Entrega de Fundadores**:
   - Al enviar la referencia de Pago Móvil o Binance Pay, el jugador recibe acceso inmediato para seguir jugando mientras el CEO aprueba el cobro.
   - Al aprobar un pago de **Edición Fundador Vitalicio (\$9.99)** en `/ceo`, el servidor asigna automáticamente su número correlativo (`#001` a `#100`), genera su código `FNDR-XXXX` y le entrega en su pantalla sus **5 Pases de Invitado de 24h**.
7. **Persistencia Permanente en Cloudflare KV (`IMPOSTER_KV`)**: Todos los pagos, fundadores, cupones de testers, configuraciones de cobro y métricas quedan respaldados permanentemente en la nube de Cloudflare.

### ✅ Bloque C: Experiencia Móvil 60/120 FPS y Seguridad

8. **Separación de Pestañas en la Corona (`PaywallModal.tsx`)**: Pestaña exclusiva para `Canjear Código` alineada en la parte superior para que el teclado móvil nunca tape el botón de activación, con botón **Pegar** y cero exposición de formatos internos.
9. **Transición SPA Cero-Parpadeo en `/ceo`**: Carga instantánea en el Frame 0 combinando `loaderData` y `localStorage` sin recargas de página.
10. **Aceleración por Hardware GPU**: Modales desmontados cuando están cerrados y animaciones promovidas a capas GPU (`will-change`, `translateZ(0)`).

### ✅ Bloque D: Rendimiento de Arranque y PWA (`v2.0.3`)

11. **Cabecera en Dos Filas**: El título y el subtítulo quedan arriba y el dock (corona, QR, volumen, ajustes y marcador) pasa a una fila propia a ancho completo, eliminando el recorte horizontal en pantallas de 360 px.
12. **Code-Splitting de Modales**: Las 6 ventanas (`Paywall`, `OnlineRoom`, `Settings`, `InstallPwa`, `Share` y `FounderPasses`) usan `React.lazy` + `Suspense`; el chunk de rutas baja de ~192 KB a ~103 KB.
13. **Cronómetro Aislado en `PhaseDiscuss`**: El reloj del debate ya no provoca re-renders del orquestador principal cada segundo.
14. **Animaciones Compuestas**: El láser del escáner usa `transform: translate3d` con `will-change`; `transition-all` se reemplazó por `transition` y el `backdrop-blur` quedó acotado a `sm:` y overlays críticos.
15. **Fuentes Autoalojadas y Preload**: Bungee y Space Grotesk servidas desde `public/fonts` (4 woff2 con `unicode-range`), cero peticiones a Google Fonts.
16. **Modo Rendimiento y `reduced-motion`**: Interruptor en Ajustes que aplica `data-perf="low"` antes del primer paint y elimina los `backdrop-filter`; el confetti se limita a 40 partículas y se desactiva con `prefers-reduced-motion`.
17. **Service Worker con Precache Real**: El build conserva el `sw.js` generado por Workbox (precache de ~30 assets, ~1,036 KiB, incluidas las fuentes) en lugar de sobrescribirlo con un stub antiguo, y el despliegue vuelve a inyectar el binding `IMPOSTER_KV` en `.output/server/wrangler.json`.
18. **Icono Optimizado**: `icon-512.png` recompreso de ~240 KB a ~160 KB sin pérdida visual.

### ✅ Bloque F: Kit Premium de Interfaz (2026-11-29)

24. **Momento de compra**: contador real de Fundadores en el paywall (RPC público), brillo holográfico en la tarjeta Fundador, latido en MÁS POPULAR, tarjeta seleccionada con ámbar sólido y texto oscuro.
25. **Momento estrella (escáner)**: volteo 3D de la carta (perspective rotateY), pulso dorado de revelación, vibración háptica acelerada, láser con color por rol (rojo impostor, violeta bufón) y carta comodín del Bufón (mecido + matiz cambiante).
26. **Contraste garantizado en tema claro**: reglas globales ámbar oscuro sobre vidrio claro con excepción marcada (.on-dark); tarjeta MÁS POPULAR legible en ambos temas.
27. **Identidad premium**: Carta de Membresía Dorada del Fundador renderizada en canvas y compartible como imagen por WhatsApp; pases de invitado como tickets perforados; bordes degradados 1px en elementos PRO; grano sutil de profundidad; splash de arranque con escáner de marca.
28. **Legibilidad móvil**: interlineado global 1.6, textos pequeños 1.45, cero desbordes horizontales (modal Multijugador) y textos sin recortes.

### ✅ Bloque G: Contenido Criollo y Robustez (2026-11-29)

29. **Categoría Criollo VE (PRO)**: 50 palabras venezolanas con pares undercover que cruzan categorías (Hallaca↔Tamales); disponible presencial y en salas online.
30. **Generador de Lotes de Cupones VIP**: el CEO crea 5-20 cupones `VIP-XXXX-NN` (24h/48h/72h/7 días) desde `/ceo → Testers`; validez en la bóveda KV, redención server-side con token de la duración del lote, Liberar/Eliminar por cupón y notificación a #pagos-imposter.
31. **Robustez P2 liquidada**: cronómetro anclado a deadline real (sin deriva), Fisher-Yates en todos los barajidos, JSON.parse del boot protegidos, listener de telemetría único y recentEvents acotado, sin sonido por tecla.

### ✅ Bloque E: Blindaje de Seguridad y Legibilidad Móvil (v2.0.3)

19. **Secretos fuera del cliente (P0-2)**: todas las sales y sellos viven en `security.server.ts` (server-only, con tripwire runtime); el bundle público quedó con **0 fugas** — lo confirma la puerta de build `scripts/verify-no-client-secrets.cjs` en cada `npm run build`/`deploy`.
20. **Sesiones emitidas por el servidor**: canje unificado `redeemAccessCodeServerFn` para todos los roles (CEO, VIP ilimitado, VIP 48h, fundador vitalicio, pase de invitado) con tokens canónicos P/T y vencimiento embebido; migración automática de sesiones heredadas.
21. **Endpoints administrativos blindados**: token CEO obligatorio en el reset de cupones, el estado de testers, el webhook y los pases de fundador; rate-limit del login CEO por IP real (8 intentos / 15 minutos).
22. **Salas online seguras (P1-6/P1-7)**: el estado de la sala se filtra por rol (palabra, señuelo, impostores y bufón nunca salen del servidor durante la ronda) y el `hasPro` se valida con un token PRO real emitido por el servidor.
23. **Legibilidad móvil**: desborde horizontal del modal Multijugador corregido, contraste ámbar garantizado en tema claro, interlineado global 1.6 y descripciones sin recortes.

### ✅ Bloque H: v2.1.0 — Protocolo de Tareas, Avisos y Catálogo Curado (2026-12-05)

32. **Protocolo de Tareas en salas online** _(retirado del código el 2026-12-07, no llegó a producción)_: tareas por jugador y medidor grupal (3 tareas con Party Pass PRO), tareas falsas y sabotajes para el impostor (luces, comunicaciones, puertas) y botón de Reunión de Emergencia.
33. **Aviso de Nueva Versión + Novedades**: el service worker emite `impostor:update-ready` al activarse una versión nueva; el toast ofrece **Recargar / Ahora no** y, tras recargar, el modal de Novedades muestra el changelog una vez por versión (`src/data/changelog.ts`).
34. **Franja de patrocinio sutil**: espacio de marca sobre **REPARTIR CARTAS** en el paso de Tema, oculto para usuarios PRO; se administra desde `src/data/ads.ts`.
35. **Catálogo curado**: se retiró el creador de listas personalizadas (y su beneficio PRO). Las categorías oficiales llegan con cada actualización; al primer arranque se limpia `localStorage.impostor-cats`.

### ✅ Bloque I: Rediseño Integral del Centro de Mando Ejecutivo `/ceo` (2026-12-07)

36. **Arquitectura y Layout Ejecutivo**: Rail lateral responsive en escritorio + pestañas horizontales scrollables en móvil; diseño unificado oscuro/glass (`amber`/`emerald`/`rose`/`blue`).
37. **Pantalla Resumen**: KPIs en tiempo real de ingresos, pagos pendientes, fundadores activos, tasa de finalización de partidas y conversión de paywall; tarjeta "Requiere tu atención" y tendencia diaria de actividad.
38. **Cobros y Pagos Avanzados**: Filtros por estado, búsqueda instantánea, totales calculados en USD con respaldo para registros antiguos, validación estricta de configuración y exportación a CSV.
39. **Gestión de Fundadores**: Emisión guiada de pases vitalicios, acordeón interactivo para consultar los 5 pases de embajador por cada fundador con enlaces directos de WhatsApp y confirmación para acciones destructivas.
40. **Cupones Dinámicos y de Fábrica**: Generador de lotes personalizados (`VIP-XXXX-NN`), recarga de las 10 ranuras de fábrica, liberación de cupones consumidos y exportación CSV.
41. **Telemetría y Auditoría Unificada**: Registro persistente en Cloudflare KV de todas las acciones sensibles del CEO (cobros, fundadores, cupones, llave maestra y métricas), con visor temporal y filtros por categoría.
42. **Seguridad y Bóveda Criptográfica**: Generador y rotación en caliente de la Llave Maestra con SHA-256, desconexión instantánea de sesiones antiguas, respaldo automático en Discord y doble confirmación protegida.

### ✅ Bloque J: Simplificación del Catálogo (2026-12-09)

43. **Retiro total de la categoría Fiesta +18**: se eliminaron la categoría, sus 60 palabras, el modal de PIN parental, el control en Configuración, la tarjeta del mazo y los campos de telemetría asociados. El catálogo queda en **11 categorías oficiales (~550 palabras)**, enfocado en juego de fiesta para todos los públicos.

---

## 🧹 Bloque K: Fin del experimento Mapa 2D, voz online y pulido CEO (2026-12-09)

44. **Mapa 2D descartado definitivamente**: se eliminaron los prototipos `mockups/mapa-2d*`, el Worker de prueba `rooms/`, `MAPA_2D.md` y `CIERRE_EXPERIMENTO_2D.md`, junto con todas sus referencias. **No habrá M1/M2 ni microtareas.**
45. **Chat de voz en la Sala Online**: WebRTC P2P (PeerJS para señalización) con micrófono del celular, silencio/activación, lista de conectados y liberación automática del micrófono al salir. El servidor solo sincroniza presencia; el audio no se graba ni pasa por Cloudflare.
46. **Panel CEO móvil**: pestaña Resumen sin desbordes en Android, navegación táctil de 44 px y contraste reforzado en Seguridad y en los avisos de actualización ("Recargar / Ahora no").

## 🚀 Bloque L: Fluidez, QR local y ruteo de Discord (2026-12-14, en local)

47. **QR local sin red**: generador propio (`src/lib/qr.ts`) renderizado en SVG (`QrCode.tsx`); se retiró la dependencia de `api.qrserver.com` en Compartir y Sala Online. Instantáneo, nítido y funcional offline.
48. **Precarga en idle**: los chunks de los 6 modales se importan en tiempo ocioso tras el primer paint (`whenIdle` con fallback para Safari).
49. **Polling eficiente de la sala**: sin re-render cuando la sala no cambió, filas de jugadores memoizadas y streams remotos de voz memoizados.
50. **Voz resiliente**: reconexión con backoff exponencial reutilizando el micrófono abierto (sin re-pedir permisos), estado de error visible y liberación del micrófono al agotar reintentos.
51. **Listas largas ligeras**: `content-visibility: auto` en listas del panel CEO, jugadores y mazo.
52. **Arranque más limpio**: telemetría offline y primer chequeo de expiración PRO diferidos al tiempo ocioso.
53. **Ruteo de Discord por canal**: categorías `pagos`, `fundador` y `metricas`; los eventos de fundador se envían al canal fundador con fallback.
54. **Legibilidad del CEO**: diálogo de reinicio de métricas con texto claro sobre fondo oscuro y ajustes de contraste en el radar de métricas.

## 🎯 Próximo foco

- **Sala Online**: validar el chat de voz en dispositivos reales (permisos de micrófono, eco con altavoz y reconexión de red) y pulir cualquier fricción reportada por el CEO.
- **Backlog**: mantener en cero los P2 de cosmética y seguir el ciclo de releases sobre `v2.1.0`.
