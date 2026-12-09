# 🎮 Imposter v2.1.0 — Party Game Cyber-Arcade (Presencial & Online)

Un juego de fiesta de deducción social, misterio y engaño (_Spyfall_). Juega en la misma sala pasando el teléfono (_Pass & Play_) o a distancia creando una **Sala Online Multijugador** en tiempo real. Escanea tu rol con el sensor biométrico y descubre a los traidores ocultos antes de que sea demasiado tarde.

---

## ✨ Características Principales (`v2.1.0`)

- **🧭 Configuración Fluida en 3 Pasos (_3-Step Cyber-Arcade Wizard_)**:
  - **Paso 1 — Jugadores**: Gestiona de 3 a 15 jugadores con avatares numerados, botón **Mezclar** para orden aleatorio y selector visual de quién inicia la ronda.
  - **Paso 2 — Reglas y Roles**: Configura el número de impostores, minutos de debate, **Modo Cómplice / Caos**, **Pista Camaleón**, **El Bufón** y **Eventos Relámpago**.
  - **Paso 3 — Categorías**: Mazo visual de tarjetas temáticas con iconos vectoriales Lucide y contador en vivo de palabras libres para evitar repeticiones.
- **🌐 Salas Online Multijugador en Tiempo Real**:
  - Crea una sala privada con código de **4 letras** o únete desde cualquier teléfono para jugar por llamada de WhatsApp, Discord o Zoom sin pasar físicamente el dispositivo.
  - Sincronización en vivo de sala de espera, revelación individual de cartas, reloj de debate, votación simultánea y resultados.
- **🦎 Pista Camaleón (_Palabra Señuelo para el Impostor_)**:
  - El impostor siempre ve su **Tarjeta Roja de Impostor** garantizada, y cuando este modo está activo recibe además una **Pista Camaleón** (palabra señuelo del mismo campo semántico) para camuflarse durante el debate.
- **🎯 Minijuego de Última Oportunidad (5 Opciones Táctiles)**:
  - Si el grupo descubre al impostor en la votación, este tiene un intento final para robar la victoria eligiendo la palabra secreta real entre **5 botones táctiles** (1 palabra real + 4 señuelos de la misma categoría).
- **🪪 Escáner Biométrico Despejado (_Hold-to-Reveal_)**:
  - Tarjeta de 2 zonas: visor superior de alta legibilidad (`Space Grotesk`) y sensor inferior para apoyar el pulgar sin tapar la palabra secreta. Incluye modo **Oscuro** y **Modo Claro (Día)** en Configuración.
- **🪄 Resultado con Palabras Legibles**:
  - La tarjeta de palabras del resultado separa _Inocentes_ e _Infiltrado_ en recuadros con color y ajuste de línea, para que palabras largas (ej. _Médanos de Coro_) se lean grandes sin recortes ni texto diminuto.
- **📚 11 Categorías Oficiales & +550 Palabras** (incluye **Criollo VE** 🇻🇪, exclusiva PRO):
  - **3 Gratuitas (Base)**: _Comida, Lugares, Animales_ (150 palabras).
  - **8 Exclusivas (PRO)**: _Criollo VE, Objetos, Profesiones, Cine y Series, Deportes, Videojuegos y Geek, Música y Artistas y Países y Maravillas_ (+400 palabras).
  - **🧩 Categorías Oficiales por Actualización**: el catálogo temático llega curado con cada release; se retiró el creador de listas personalizadas para mantener la calidad y la seguridad del contenido.
  - **📣 Aviso de Nueva Versión + Novedades**: toast PWA con **Recargar / Ahora no** y modal de changelog que se muestra una vez por versión (`src/data/changelog.ts`).
  - **📢 Franja de Patrocinio Sutil**: espacio de marca sobre **REPARTIR CARTAS**, oculto para usuarios PRO; los anuncios se editan en `src/data/ads.ts`.
- **🃏 Rol Especial: El Bufón (PRO)**: Un jugador conoce la palabra secreta pero gana en solitario si logra actuar sospechoso y hacer que el grupo lo vote.
- **⚡ Eventos Relámpago de Ronda y Ruleta de Retos (PRO)**: Modificadores sorpresa para el debate y ruleta de penitencias al finalizar la partida.
- **👑 Sistema Party Pass PRO, Prueba Gratuita de 1 Ronda & Auto-Entrega de Fundadores**:
  - Modal de la Corona dividido en **2 pestañas independientes** (`Planes VIP` | `Canjear Código`) optimizado para teclados móviles con botón **Pegar** en 1 toque.
  - **Prueba Gratuita VIP de 1 Ronda** para que cualquier grupo pruebe todas las funciones PRO al instante.
  - **Desbloqueo Provisional Instantáneo** al reportar una transferencia para no interrumpir la fiesta, y **Auto-Entrega del Pase Fundador Vitalicio (`#001` a `#100` + 5 Pases de Invitado de 24h)** al aprobarse el cobro.
- **💾 Persistencia Permanente en Cloudflare KV (`IMPOSTER_KV`)**:
  - Bóveda distribuida en el Edge que conserva permanentemente fundadores, pases de invitado, reportes de cobro, configuración bancaria, cupones de prueba y telemetría global.
- **⚡ Rendimiento Móvil 60/120 FPS, Arranque Ligero y PWA Offline**:
  - Cabecera en **dos filas** (título + dock) que elimina el recorte horizontal en móviles de 360 px, con viewport sin zoom accidental y `overflow-x: hidden`.
  - **Modales bajo demanda** (`React.lazy` + `Suspense`): el chunk de rutas se redujo de ~192 KB a ~103 KB y las ventanas solo se descargan al abrirse.
  - **Cronómetro de debate aislado** en `PhaseDiscuss` (sin re-renderizar toda la app cada segundo) y animaciones aceleradas por GPU (`transform`, `will-change`).
  - **Fuentes autoalojadas** (Bungee + Space Grotesk en `public/fonts`, con `preload`) y **Service Worker Workbox con precache de ~30 assets**, incluido `offline.html`.
  - **Modo Rendimiento** opcional en Ajustes: desactiva todos los `backdrop-filter` si el dispositivo va lento. El confetti se limita a 100 partículas (40 en modo rendimiento) y respeta `prefers-reduced-motion`.

---

## 🎯 Flujo de la Partida

1. **Paso 1 — Sala de Jugadores**:
   - Agrega los nombres de los participantes (3–6 en versión gratuita, hasta 15 en versión PRO) o abre una **Sala Online** para jugar cada uno desde su móvil.
2. **Paso 2 — Reglas y Roles**:
   - Ajusta el número de impostores, el tiempo de debate y activa modificadores como **Pista Camaleón**, **El Bufón** o **Eventos Relámpago**.
3. **Paso 3 — Selección de Categoría**:
   - Elige una tarjeta del mazo temático o selecciona **Aleatoria** para dejar que el juego escoja.
4. **Fase de Revelación (_Pass & Play_ u _Online_)**:
   - Cada jugador mantiene presionado el escáner biométrico para ver su palabra secreta (o su tarjeta roja de Impostor / tarjeta púrpura de Bufón).
5. **Fase de Debate**:
   - El jugador inocente seleccionado inicia la ronda diciendo una palabra relacionada mientras corre el reloj radial con efectos de sonido Web Audio API.
6. **Votación & Última Oportunidad**:
   - El grupo vota para atrapar a los impostores. Si un impostor es descubierto, se activa el minijuego de **5 palabras** para intentar robar el triunfo.

---

## 👑 Comparativa: Versión Normal (Gratis) vs. Party Pass PRO

| Característica                             | 🟢 Normal (Gratis)                         | 👑 Party Pass PRO (Pago)                                                    |
| :----------------------------------------- | :----------------------------------------- | :-------------------------------------------------------------------------- |
| **Límite de Jugadores**                    | 3 a 6 jugadores                            | **Hasta 15 jugadores** (Salas grandes)                                      |
| **Prueba Gratuita VIP**                    | **1 Ronda Completa Gratis** con todo PRO   | Acceso ilimitado durante la vigencia del pase                               |
| **Categorías Base (150 palabras)**         | ✅ Incluidas (_Comida, Lugares, Animales_) | ✅ Incluidas                                                                |
| **Packs PRO Exclusivos (400+ palabras)**   | 🔒 Bloqueado                               | ✅ _Criollo VE, Cine, Deportes, Geek, Objetos, Profesiones, Música, Países_ |
| **Modos y Roles Especiales**               | Modo Cómplice y Modo Caos                  | + **Pista Camaleón**, **El Bufón** y **Eventos Relámpago**                  |
| **Categorías Oficiales por Actualización** | ✅ Catálogo curado                         | ✅ Incluidas                                                                |
| **Avisos de Nueva Versión y Novedades**    | ✅ Incluidos                               | ✅ Incluidos                                                                |
| **Espacio de Patrocinio**                  | Visible (franja sutil)                     | Oculto                                                                      |
| **Salas Online & Código QR**               | ✅ Incluidas                               | ✅ Incluidas                                                                |

---

## 🛡️ Seguridad y Protección (12 Blindajes Activos)

> 📄 Consulta la guía técnica detallada en **[`SEGURIDAD.md`](./SEGURIDAD.md)**.

1. **🔒 Cero Claves en Texto Plano (Hashing SHA-256 + Anti-Fuerza Bruta)**.
2. **🛡️ Sesiones Emitidas por el Servidor con Vencimiento Embebido (Anti-F12 Tampering)**.
3. **🔑 Generador y Rotación Dinámica de Llave Maestra en Vivo (Revocación Instantánea)**.
4. **💾 Bóveda Persistente en Cloudflare KV (`IMPOSTER_KV`) con Sincronización Edge**.
5. **🕵️ Cero Exposición de Prefijos o Formatos Internos en la Ventana Pública de Canje**.
6. **🧹 Cero Importación de Categorías Externas (se retiró el parser JSON de listas personalizadas).**
7. **🌐 Cabeceras HTTP Anti-Clonación (`public/_headers`)**.
8. **🚦 Anti-Spam Rate Limiting y Sanitización Anti-XSS en Pasarela de Pagos**.
9. **🏗️ Secretos Exclusivamente Server-Only (`security.server.ts` + Puerta de Build Anti-Secretos)**.
10. **🎟️ Canje Unificado Server-Side + Endpoints Administrativos con Token CEO y Rate-Limit por IP**.
11. **🎮 Salas Online con Filtrado de Secretos por Rol y PRO Validado por el Servidor**.
12. **🚨 Expiración Real de los Pases de Pago Anclada a la Aprobación (Revocación en Caliente)**.

---

## 🚀 Instalación, Ejecución y Despliegue

### **Requisitos**

- **Node.js 18+**
- **npm 9+**

### **Instalar Dependencias**

```bash
npm install
```

### **Servidor de Desarrollo Local**

```bash
npm run dev
```

Accede en tu navegador a: `http://localhost:8080`

### **Ejecutar Pruebas y Linter**

```bash
npm run lint
npm test
```

### **Despliegue a Producción (Cloudflare Workers + KV)**

Compila la aplicación, deja intacto el `sw.js` generado por Workbox (precache de ~30 assets, incluidas las fuentes), inyecta automáticamente el enlace a `IMPOSTER_KV` en `.output/server/wrangler.json` y despliega el Worker `imposter` en `https://imposter.manu-07games.workers.dev`:

```bash
npm run deploy
```

Tras el despliegue, el Worker debe exponer los bindings `ASSETS` e `IMPOSTER_KV`. El Service Worker se registra con `updateViaCache: "none"` y se actualiza solo al volver a primer plano, sin recargar a mitad de partida.

---

## 🏗️ Stack Tecnológico

- **Frontend & SSR**: React 19 + TypeScript + TanStack Start (Router + SSR)
- **Estilos & Motion**: Tailwind CSS v4 + Animaciones aceleradas por GPU (`transform`, `will-change`) + Modo Rendimiento
- **Tipografía**: Fuentes Bungee y Space Grotesk autoalojadas en `public/fonts` (0 peticiones a Google Fonts)
- **Iconografía**: Lucide React (100% libre de emojis en la interfaz)
- **Audio Engine**: Web Audio API sintetizada (_zero-asset / zero-latency_)
- **Bundler & PWA**: Vite + `vite-plugin-pwa` (Workbox `generateSW` con precache) + Screen Wake Lock
- **Edge Runtime & Base de Datos**: Cloudflare Workers + Cloudflare KV (`IMPOSTER_KV`)
- **Bot & Copiloto IA**: Discord.js v14 + Google Gemini Flash Lite + OpenRouter + Groq Cloud en Render (`https://atlas-bot-2xh4.onrender.com`)
- **Testing**: Vitest + Testing Library

## Versión Android (TWA / Bubblewrap)

- **Package Name:** `dev.manu07games.imposter`
- **Dominio vinculado:** `https://imposter.manu-07games.workers.dev`
- **Verificación de pantalla completa:** El archivo `public/.well-known/assetlinks.json` vincula la firma digital de la APK con el dominio web. **No eliminar** este archivo ni moverlo fuera de `public/.well-known/`.
- **Despliegue web:** Los cambios en el juego web se publican ejecutando `npm run deploy` (despliega en Cloudflare Workers). Al actualizar la web, la APK instalada en Android recibe los cambios automáticamente sin necesidad de recompilar.
- **Proyecto Android:** Los archivos fuente de Android (`twa-manifest.json`, `.apk`, `.aab`) y la llave privada (`android.keystore`) se encuentran fuera de este repositorio (respaldados en Google Drive / carpeta local `Imposter-Android`).
