/**
 * Adaptador de almacenamiento de Imposter.
 *
 * Aísla la app del proveedor: hoy corre sobre Cloudflare KV, pero cualquier
 * backend (Redis, SQLite, Postgres, S3…) puede implementar esta interfaz sin
 * tocar la lógica de negocio. También expone el bucket de respaldo (R2) como
 * ayuda opcional de recuperación ante desastres.
 */

export interface AppStorage {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete?(key: string): Promise<void>;
}

interface R2Like {
  put(key: string, value: string): Promise<unknown>;
}

function getEnv():
  { IMPOSTER_KV?: KvLike | undefined; IMPOSTER_R2?: R2Like | undefined } | undefined {
  return (
    globalThis as unknown as {
      __env__?: { IMPOSTER_KV?: KvLike; IMPOSTER_R2?: R2Like };
    }
  ).__env__;
}

/** Envuelve un namespace tipo KV de Cloudflare en la interfaz de la app. */
export function createKvStorage(kv: KvLike): AppStorage {
  return {
    get: (key) => kv.get(key),
    put: (key, value, options) => kv.put(key, value, options),
    delete: async (key) => {
      if (kv.delete) await kv.delete(key);
    },
  };
}

/** Almacenamiento activo, o `null` si el runtime no tiene binding (dev/tests). */
export function getAppStorage(): AppStorage | null {
  const kv = getEnv()?.IMPOSTER_KV;
  return kv ? createKvStorage(kv) : null;
}

/** Bucket de respaldo enlazado, o `null` si no está configurado. */
export function getBackupBucket(): R2Like | null {
  return getEnv()?.IMPOSTER_R2 ?? null;
}

/** Cada cuánto se permite un respaldo automático de la bóveda (10 minutos). */
const BACKUP_MIN_INTERVAL_MS = 10 * 60 * 1000;
let lastBackupAt = 0;

/**
 * Copia un snapshot a R2 (si hay bucket enlazado): uno con marca de tiempo y
 * `latest.json`. Nunca lanza: si el respaldo falla la app sigue funcionando.
 * Devuelve `true` solo si se escribió.
 */
export async function backupSnapshot(
  name: "vault" | "telemetry" | "audit",
  value: string,
  options?: { force?: boolean },
): Promise<boolean> {
  const bucket = getBackupBucket();
  if (!bucket) return false;
  const now = Date.now();
  if (!options?.force && now - lastBackupAt < BACKUP_MIN_INTERVAL_MS) return false;
  lastBackupAt = now;
  const stamp = new Date(now).toISOString().replace(/[:.]/g, "-");
  try {
    await bucket.put(`snapshots/${name}/${stamp}.json`, value);
    await bucket.put(`snapshots/${name}/latest.json`, value);
    return true;
  } catch {
    return false;
  }
}
