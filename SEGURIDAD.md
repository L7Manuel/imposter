# 🛡️ Arquitectura de Seguridad y Blindaje — Imposter (v2.1.0)

Este documento detalla las **12 capas de seguridad (Blindajes)** implementadas en **Imposter** para proteger la aplicación en producción (`https://imposter.manu-07games.workers.dev`) contra inspección de código, manipulación de almacenamiento local, filtración de prefijos internos, inyección de datos maliciosos, clonación mediante _iframes_, fuerza bruta, falsificación de credenciales y trampas en salas online.

> **Novedad v2.0.3 (Blindajes 9–12):** todos los secretos criptográficos salieron del bundle del navegador (`security.server.ts`, server-only), las sesiones y tokens se **emiten desde el servidor**, los endpoints administrativos exigen token CEO con rate-limit por IP, y las salas online filtran los secretos de la partida por rol. La validez de estas reglas la comprueba una **puerta de build** que falla el despliegue si algún secreto aparece en el bundle cliente.

---

## 🔒 Blindaje 1: Cero Claves en Texto Plano + Hashing Criptográfico SHA-256

### **Amenaza mitigada**

En aplicaciones web cliente (_Single Page Applications_), cualquier usuario curioso puede abrir las Herramientas de Desarrollador (`F12` ➔ _Sources_) y buscar palabras clave dentro del código JavaScript compilado para intentar descubrir códigos de acceso.

### **Solución implementada ([`src/lib/security.server.ts`](./src/lib/security.server.ts), server-only)**

1. **Eliminación total de texto plano**: Ninguna clave maestra ni cupón promocional existe escrito como texto plano en el código fuente ni en el bundle de producción.
2. **Motor SHA-256 puro (RFC 6234) con _Salt_**:
   - El usuario introduce su código en el modal `Party Pass PRO`; el texto crudo viaja por RPC y la normalización, el hashing (`token = sha256(CODE_SALT + input)`) y la verificación ocurren **íntegramente en el Worker de Cloudflare**.
   - El navegador jamás conoce `CODE_SALT`, `VERIFY_SALT` ni ningún sello de firma.
3. **Protección Anti-Fuerza Bruta (_Rate Limiting_)**:
   - Si un usuario falla **5 intentos consecutivos** de canje, la UI bloquea el campo durante **30 segundos** con cuenta regresiva.
   - Además, el login CEO tiene un rate-limit **por IP real** (`CF-Connecting-IP`) de 8 intentos / 15 minutos (Blindaje 12).

---

## 🛡️ Blindaje 2: Sesiones Emitidas por el Servidor (Anti-F12 Tampering)

### **Amenaza mitigada**

Si una aplicación guarda estados simples como `localStorage.setItem("impostor-pro-unlocked", "true")`, un usuario puede escribir `"true"` manualmente, o intentar fabricar tokens propios. Con secretos en el bundle, además, podía **forjar** códigos de fundador, pases de invitado y tokens PRO completos.

### **Solución implementada ([`src/lib/security.server.ts`](./src/lib/security.server.ts) & [`src/routes/index.tsx`](./src/routes/index.tsx))**

1. **El servidor emite, el cliente solo almacena**: todo canje pasa por `redeemAccessCodeServerFn`, que verifica el código contra la bóveda real y devuelve un **token de sesión canónico firmado** (`check(8) + P|T + vencimiento(10) + nonce(45)`). El cliente no genera, firma ni valida criptografía: guarda el token y deriva su vencimiento por simple parseo (`readLocalProSession`).
2. **Vencimiento embebido en el token**: los pases con duración (48h de testers, 24h de invitados, planes de pago) llevan su expiración dentro del propio token firmado; borrar `localStorage` no regala tiempo extra, y un pase vencido se rechaza aunque el almacenamiento diga lo contrario.
3. **Migración asistida**: las sesiones heredadas de versiones anteriores se re-acreditan con `migrateProSessionServerFn` (incluye grandfathering de fundadores contra la bóveda `FNDR`) y se re-emitEN en formato canónico.
4. **Inmunidad ante falsificación**: sin `PURCHASE_SEAL` ni las sales en el navegador, no existe camino para fabricar un token que el servidor acepte.

---

## 🔑 Blindaje 3: Generador y Rotación Dinámica de Llave Maestra CEO en Vivo

### **Amenaza mitigada**

Si el administrador inicia sesión en un teléfono prestado o desea cambiar periódicamente su credencial maestra sin tocar código ni redesplegar la aplicación.

### **Solución implementada ([`src/routes/ceo.tsx`](./src/routes/ceo.tsx) & [`src/lib/coupon-server.ts`](./src/lib/coupon-server.ts))**

- En la pestaña **`Llave CEO`** del panel `/ceo`, el administrador puede generar nuevas llaves maestras firmadas criptográficamente o escribir una personalizada.
- Al activarla en 1 toque:
  1. Se actualiza el hash maestro activo en **Cloudflare KV (`IMPOSTER_KV`)**.
  2. Cualquier sesión anterior abierta en otros dispositivos queda **revocada de inmediato**.
  3. El bot **Atlas** envía automáticamente una copia de respaldo al canal privado de Discord del CEO.
  4. Incluye botón de emergencia para **Restaurar Llave de Fábrica** en cualquier momento.

---

## 🕵️ Blindaje 4: Limpieza Total de Formatos y Pistas Internas en la Ventana Pública

### **Amenaza mitigada**

Mostrar placeholders o etiquetas de ejemplo con el formato interno de los códigos (`FNDR-...`, `VIP-...` o menciones a llaves administrativas) en la ventana pública de canje incita a los usuarios a intentar adivinar combinaciones.

### **Solución implementada ([`src/components/modals/PaywallModal.tsx`](./src/components/modals/PaywallModal.tsx))**

- La pestaña pública **`Canjear Código`** utiliza únicamente textos genéricos (`"Ingresa tu código promocional o pase de invitado"`, placeholder `"ESCRIBE TU CÓDIGO AQUÍ..."`).
- Cero menciones a códigos de fundador, cupones de tester o llaves ejecutivas en la interfaz pública de los jugadores.

---

## 💾 Blindaje 5: Bóveda Persistente en Cloudflare KV (`IMPOSTER_KV`)

### **Amenaza mitigada**

Los entornos serverless reinician su memoria RAM periódicamente; si los cupones de 1 solo uso o los pases de fundador solo vivieran en RAM, un reinicio de instancia permitiría reutilizar un cupón ya gastado.

### **Solución implementada ([`src/lib/coupon-server.ts`](./src/lib/coupon-server.ts) & [`src/lib/telemetry-server.ts`](./src/lib/telemetry-server.ts))**

- Todos los canjes de cupones, pases de fundador, pases de invitado de 24h y aprobaciones de cobro se sincronizan y persisten en **Cloudflare KV (`IMPOSTER_KV`)**, garantizando que un código de 1 solo uso jamás pueda reutilizarse aunque el Worker escale o se reinicie.

---

## 🧹 Blindaje 6: Sanitización Estricta de Entradas y Configuración de Pagos

### **Amenaza mitigada**

La configuración de cobro y las referencias de pago viajan desde el panel CEO y desde el móvil del jugador; sin normalización, un valor manipulado podría inyectar HTML en los embeds de Discord, romper el arranque con un `JSON.parse` corrupto o dejar montos y cuentas en estados inválidos.

### **Solución implementada ([`src/lib/payment-config.ts`](./src/lib/payment-config.ts) & [`src/lib/coupon-server.ts`](./src/lib/coupon-server.ts))**

- `sanitizePaymentConfig` normaliza y valida cada campo (banco, teléfono, cédula, titular, tasa Bs/$, Binance Pay, WhatsApp y precios): los tipos incorrectos o los valores vacíos caen a la configuración por defecto, y los montos solo se aceptan si son números positivos.
- Las referencias de pago se limpian de caracteres peligrosos (`<`, `>`) y se validan antes de persistir en `IMPOSTER_KV` o enviarse a Discord.
- Los `JSON.parse` del arranque están protegidos con `try/catch` y respaldo en la configuración por defecto, de modo que un almacenamiento corrupto no aborta la hidratación.
- Se retiró el parser de categorías externas junto con el creador de listas personalizadas: la app ya no acepta paquetes JSON de usuario, solo el catálogo oficial.

---

## 🌐 Blindaje 7: Cabeceras HTTP de Seguridad en Cloudflare ([`public/_headers`](./public/_headers))

| Cabecera HTTP             | Valor Configurado                                             | Protección                                                                         |
| :------------------------ | :------------------------------------------------------------ | :--------------------------------------------------------------------------------- |
| `X-Frame-Options`         | `DENY`                                                        | Impide que páginas piratas incrusten el juego dentro de un `<frame>` o `<iframe>`. |
| `Content-Security-Policy` | `frame-ancestors 'none'; object-src 'none'; base-uri 'self';` | Estándar anti-_Clickjacking_ e inyección de objetos externos.                      |
| `X-Content-Type-Options`  | `nosniff`                                                     | Bloquea el _MIME-sniffing_ del navegador.                                          |
| `Referrer-Policy`         | `strict-origin-when-cross-origin`                             | Protege la privacidad de las rutas internas al navegar hacia enlaces externos.     |
| `Permissions-Policy`      | `camera=(), microphone=(), geolocation=(), payment=()`        | Bloquea el acceso a sensores sensibles del teléfono que el juego no necesita.      |

---

## 🚦 Blindaje 8: Anti-Spam Rate Limiting en Pagos

- **Límite Estricto**: Máximo **3 envíos de comprobantes cada 2 minutos** en `submitPaymentProofServerFn`, con contador por IP para evitar inundar la cola de cobros o el canal de Discord.
- **Defensa en profundidad**: toda referencia recibida pasa además por la sanitización del Blindaje 6 antes de tocar `IMPOSTER_KV` o los embeds de Discord.

---

## 🏗️ Blindaje 9: Secretos Exclusivamente Server-Only (`security.server.ts`)

### **Amenaza mitigada**

Hasta `v2.0.2`, las sales (`CODE_SALT`, `VERIFY_SALT`), los sellos de firma (`PURCHASE_SEAL`, `CEO_ROTATED_SEAL`), el secreto de llaves CEO dinámicas y la semilla de cifrado de la bóveda VIP vivían en `security.ts`, que el bundler incluía en el **bundle público del navegador**. Con ellos, cualquiera podía forjar códigos de fundador vitalicio, pases de invitado, tokens PRO infinitos y llaves CEO.

### **Solución implementada (P0-2)**

1. **Separación física**: todo material de forja vive en [`src/lib/security.server.ts`](./src/lib/security.server.ts) (server-only). El [`src/lib/security.ts`](./src/lib/security.ts) compartido solo contiene lo inocuo: `sha256`, claves de almacenamiento, hashes VIP (públicos, no permiten forjar nada) y parseo de tokens.
2. **Tripwire en runtime**: si `security.server.ts` llegara a evaluarse en un navegador, lanza error inmediato en vez de exponer los secretos en silencio.
3. **Puerta de build anti-secretos**: [`scripts/verify-no-client-secrets.cjs`](./scripts/verify-no-client-secrets.cjs) escanea `.output/public` buscando 10 patrones de secreto tras cada `npm run build` / `npm run deploy`; si encuentra una fuga, **el despliegue falla**.

---

## 🎟️ Blindaje 10: Canje Unificado y Endpoints Administrativos con Token CEO

### **Amenaza mitigada**

Endpoints públicos sin autorización permitían borrar cupones usados, redirigir webhooks de pagos a un Discord ajeno, pedir los 5 pases de invitado de cualquier fundador y probar el login CEO sin límite.

### **Solución implementada (Bloques 2 y 4)**

1. **Canje unificado** (`redeemAccessCodeServerFn`): un único RPC verifica y ejecuta todos los roles (CEO, VIP ilimitado, VIP 48h, fundador vitalicio, pase de invitado) contra la bóveda real y emite el token de sesión. Sin conexión no hay canje.
2. **Token CEO obligatorio** en `reset` de cupones, estado de testers, webhook de Discord y pases de fundador (que además acepta el código `FNDR` del propio fundador como credencial legítima).
3. **Rate-limit del login CEO por IP real** (`CF-Connecting-IP` → fallback `X-Forwarded-For`): 8 intentos / 15 minutos, contador en memoria + KV con TTL, limpio al acertar.
4. **Sin webhook del cliente**: las notificaciones de Discord siempre salen de la configuración del CEO almacenada en KV; el parámetro `discordWebhookUrl` del cliente fue eliminado.

---

## 🎮 Blindaje 11: Salas Online con Filtrado por Rol y PRO Validado

### **Amenaza mitigada**

Cualquiera con el código de 4 letras de una sala podía sondear el estado y recibir la palabra secreta, la palabra señuelo y **quién es el impostor**. Además, el `hasPro` de la sala lo declaraba el cliente: cualquiera pedía salas de 15 jugadores y bufón gratis.

### **Solución implementada (P1-6 / P1-7)**

1. **Vista filtrada por rol** (`buildRoomView` en [`src/lib/room-server.ts`](./src/lib/room-server.ts), aplicada a **todas** las server functions que devuelven sala): durante una ronda activa, la palabra solo sale a inocentes y bufón, el señuelo solo al impostor y los índices secretos nunca salen del servidor. El rol propio llega resuelto (`selfIsImpostor`/`selfIsJester`). En la fase de resultado se revela todo a todos.
2. **Espectadores a ciegas**: quien no está en la lista de jugadores no recibe secretos aunque sondee con el código.
3. **PRO decidido por el servidor** (`resolveServerPro`): crear o configurar una sala con PRO exige un **token PRO real emitido por el servidor** (o sesión CEO válida). Sin él, la sala queda en modo Gratis (6 jugadores, sin bufón).

---

## 🚨 Blindaje 12: Expiración Real de los Pases de Pago

### **Amenaza mitigada**

Antes de `v2.0.2`, consultar el estado de un pago renovaba el vencimiento calculado en cada consulta (`Date.now() + duración`), convirtiendo cualquier pase en renovable infinito borrando una clave de `localStorage`.

### **Solución implementada**

- El vencimiento se **ancla a la fecha de aprobación** del pago y se emite **una sola vez** (`ensurePaymentEntitlement`), embebido en el token firmado (`T` + segundos Unix) o como marca vitalicia (`P`).
- La app comprueba el vencimiento cada 30 s con la partida abierta (revocación en caliente) y el servidor rechaza tokens vencidos aunque el almacenamiento local diga lo contrario.

---

## ✅ Verificación Automatizada

La criptografía (vectores RFC 6234), la rotación de llaves maestras, los pases de fundador e invitados, la emisión de sesiones y la ausencia de secretos en el módulo compartido cuentan con **18 pruebas automatizadas** en [`src/test/app-routing.test.tsx`](./src/test/app-routing.test.tsx) y [`src/test/security-expiry.test.ts`](./src/test/security-expiry.test.ts). Además, `npm run build` ejecuta la puerta anti-secretos (`verify-no-client-secrets.cjs`) sobre el bundle generado:

```bash
npm test
npm run build
```
