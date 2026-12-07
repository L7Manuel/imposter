# 🛰️ imposter-rooms — servidor de salas M2 (prueba)

Worker de **Cloudflare Durable Objects** para la F2 (Mapa 2D). Una instancia `RoomDO`
por sala, WebSocket JSON a **20 Hz**, snapshots + eventos discretos, clamp de velocidad
y zona caminable server-side.

> **Estado:** M2 completado. Existe un **entorno de prueba aislado** desplegado con
> aprobación del CEO (2026-12-05). **No está integrado en el juego ni enlazado desde
> producción**; el pase a producción es el hito M4.

## Endpoints (entorno de prueba)

| Recurso           | URL                                                                       |
| :---------------- | :------------------------------------------------------------------------ |
| Health            | `https://imposter-rooms.manu-07games.workers.dev/health`                  |
| WebSocket         | `wss://imposter-rooms.manu-07games.workers.dev/ws?room=CODIGO`            |
| Cliente de prueba | `https://imposter-map-test.manu-07games.workers.dev/net.html?room=CODIGO` |

Abre el cliente en **2+ pestañas** con el mismo `room` y distinto `name`/`color`.
Flechas/WASD para moverse.

## Desarrollo local

```powershell
npm install
npm run dev        # http://localhost:8788 · /health para diagnóstico
npm run test:load  # 15 clientes WebSocket durante 60 s
```

El cliente local se sirve aparte: `npx serve ../mockups/mapa-2d-pixi` y abre
`http://localhost:3000/net.html?room=CODIGO` (usa `ws://localhost:8788`).

## Despliegue (solo prueba)

```powershell
npm run deploy        # Worker de salas (wrangler 3)
npm run deploy:client # Cliente estático (wrangler 4) -> imposter-map-test
```

- El Durable Object usa la migración **SQLite** (`new_sqlite_classes`), disponible en
  el plan gratuito de Workers. La migración clásica `new_classes` exige plan pago.
- `rooms/` tiene su propio `tsconfig` y `wrangler.toml`; el eslint raíz lo ignora y
  `npm run deploy` de la app **no lo toca**.
- El `RoomDO` vive en memoria y se evicta al quedar vacío: M2 no persiste nada.
