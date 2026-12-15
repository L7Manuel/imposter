# 🗄️ Runbook: respaldo y restauración de la bóveda (R2 → KV)

**Aplica a:** Imposter en Cloudflare Workers
**Última actualización:** 2026-12-14

---

## 1. Qué se respalda y cuándo

- **Bóveda completa** (fundadores, pagos, configuración de cobro, cupones, hash de la llave CEO y metadatos) en un único snapshot JSON.
- Se escribe en KV con la clave `imposter:vault:v2`.
- Tras cada guardado exitoso en KV, el servidor copia el snapshot a R2 (si el bucket está enlazado):
  - `snapshots/vault/<fecha ISO>.json` (histórico)
  - `snapshots/vault/latest.json` (último estado)
- **Límite del respaldo automático:** máximo uno cada 10 minutos → **RPO ≈ 10 minutos** (lo escrito en los últimos 10 min podría perderse en un desastre).
- Si R2 no está enlazado o falla, la app sigue funcionando: el respaldo es best-effort y nunca bloquea.

## 2. Activación (una sola vez)

1. Crear el bucket (requiere cuenta Cloudflare autenticada):
   ```powershell
   npx wrangler r2 bucket create imposter-backups
   ```
2. Enlazarlo al Worker. Opción recomendada (quede en el build, igual que `IMPOSTER_KV`):
   - En `package.json`, dentro del script `build`, añadir al JSON del worker:
     ```js
     c.r2_buckets = [{ binding: "IMPOSTER_R2", bucket_name: "imposter-backups" }];
     ```
   - (Alternativa) Dashboard → Workers & Pages → `imposter` → Settings → Bindings → R2 bucket → nombre `IMPOSTER_R2`.
3. Regla de ciclo de vida en el bucket (Dashboard → R2 → `imposter-backups` → Settings → Lifecycle): borrar objetos con prefijo `snapshots/` después de **90 días** para no acumular.
4. Desplegar (`npm run deploy`).

> El código ya detecta el binding: `getBackupBucket()` en `src/lib/storage.ts`. Sin bucket, no hace nada.

## 3. Restauración (cuando haga falta)

**Datos necesarios**

- Namespace KV de producción: `7180313d223a4cb795b35e141478d18c`
- Clave de la bóveda: `imposter:vault:v2`
- Bucket de respaldo: `imposter-backups`

**Paso 0 — seguridad: guarda el estado actual antes de sobrescribir**

```powershell
npx wrangler kv key get --namespace-id 7180313d223a4cb795b35e141478d18c "imposter:vault:v2" --remote > vault-actual.json
```

**Paso 1 — descarga el respaldo elegido**

```powershell
npx wrangler r2 object get imposter-backups/snapshots/vault/latest.json --file vault-backup.json
```

(Para un punto concreto, usa `snapshots/vault/<fecha>.json`.)

**Paso 2 — valida el JSON antes de restaurar**

```powershell
node -e "JSON.parse(require('fs').readFileSync('vault-backup.json','utf8')); console.log('JSON válido')"
```

**Paso 3 — restaura en KV**

```powershell
npx wrangler kv key put --namespace-id 7180313d223a4cb795b35e141478d18c "imposter:vault:v2" --path vault-backup.json --remote
```

**Paso 4 — verificación**

1. Espera hasta **60 segundos** (KV es eventualmente consistente).
2. Abre la app y entra a `/ceo` con la llave maestra.
3. Comprueba: fundadores listados, pagos con su estado, cupones, configuración de cobro.
4. Haz un canje de prueba (cupón de tester) y confirma que se persiste.

**RTO estimado:** 10–15 minutos si el backup es reciente.

> Si se restauró por un `put` corrupto, el problema pudo ser de datos: revisa el JSON antes de re-subir y usa el snapshot anterior más sano.

## 3.b Alternativa sin R2: exportación manual del backup

Si R2 no está activado (o como respaldo extra), exporta la bóveda a un archivo y guárdalo fuera de Cloudflare (tu PC, disco externo, GitHub privado, otro cloud):

```powershell
npx wrangler kv key get --namespace-id 7180313d223a4cb795b35e141478d18c "imposter:vault:v2" --remote > backup-vault-2026-12-14.json
```

- **Frecuencia recomendada:** semanal, y siempre antes de cambios grandes (rotación de llave, migraciones, deploy riesgoso).
- **Dónde guardarlo:** al menos 2 copias (PC + nube privada). Nunca en un repo público: el JSON contiene datos de pagos y cupones.
- **Restaurarlo:** es el mismo Paso 2 al 4 de la sección 3, usando el archivo exportado en vez del objeto de R2.

> Esta alternativa no reemplaza al respaldo automático: depende de que alguien se acuerde de hacerlo.

## 4. Migración de emergencia a otro servidor

El adaptador (`src/lib/storage.ts`) desacopla la app de Cloudflare:

1. Implementa `AppStorage` en el destino (Redis, Postgres, SQLite, S3…).
2. Sustituye `getAppStorage()` por tu implementación.
3. Restaura el snapshot de R2 en el nuevo backend (mismo JSON).
4. Cambia el preset de Nitro del destino y despliega (ver `ESTUDIO_PORTABILIDAD_Y_ONLINE_2026-12-14.md`).

Los secretos de Discord (`DISCORD_*_WEBHOOK_URL`) se configuran igual en el destino.

## 5. Simulacro recomendado (trimestral)

En local (`npm run dev` con KV local de wrangler):

1. Genera actividad (crea un cupón o pago de prueba).
2. Descarga el `latest.json` local o copia `.wrangler` del KV de desarrollo.
3. Borra el estado local, restaura el JSON y confirma que los datos vuelven.
4. Anota fecha y resultado en este documento.

| Fecha | Resultado | Notas                      |
| ----- | --------- | -------------------------- |
| —     | —         | Pendiente primer simulacro |
