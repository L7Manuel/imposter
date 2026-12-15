// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";

import { backupSnapshot, createKvStorage, getAppStorage, getBackupBucket } from "@/lib/storage";

type EnvLike = { IMPOSTER_KV?: unknown; IMPOSTER_R2?: unknown };

function setEnv(env: EnvLike | undefined) {
  (globalThis as unknown as { __env__?: EnvLike | undefined }).__env__ = env;
}

function makeKv() {
  const store = new Map<string, string>();
  const puts: Array<{ key: string; value: string; options?: { expirationTtl?: number } }> = [];
  return {
    store,
    puts,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, options?: { expirationTtl?: number }) {
      store.set(key, value);
      puts.push({ key, value, ...(options ? { options } : {}) });
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

function makeBucket(fail = false) {
  const objects = new Map<string, string>();
  return {
    objects,
    async put(key: string, value: string) {
      if (fail) throw new Error("R2 caído");
      objects.set(key, value);
    },
  };
}

afterEach(() => {
  setEnv(undefined);
});

describe("Adaptador de almacenamiento", () => {
  it("sin binding no hay almacenamiento ni bucket", () => {
    setEnv(undefined);
    expect(getAppStorage()).toBeNull();
    expect(getBackupBucket()).toBeNull();
  });

  it("envuelve un KV: get/put con TTL/delete", async () => {
    const kv = makeKv();
    setEnv({ IMPOSTER_KV: kv });
    const storage = getAppStorage();
    expect(storage).not.toBeNull();

    await storage!.put("clave", "valor", { expirationTtl: 60 });
    expect(await storage!.get("clave")).toBe("valor");
    expect(kv.puts[0]?.options).toEqual({ expirationTtl: 60 });

    await storage!.delete("clave");
    expect(await storage!.get("clave")).toBeNull();
  });

  it("delete es no-op si el backend no lo soporta", async () => {
    const storage = createKvStorage({
      get: async () => null,
      put: async () => {},
    });
    await expect(storage.delete("x")).resolves.toBeUndefined();
  });
});

describe("Respaldo en R2", () => {
  it("sin bucket enlazado no hace nada", async () => {
    setEnv(undefined);
    await expect(backupSnapshot("vault", "{}", { force: true })).resolves.toBe(false);
  });

  it("escribe snapshot con marca de tiempo y latest.json", async () => {
    const bucket = makeBucket();
    setEnv({ IMPOSTER_R2: bucket });
    await expect(backupSnapshot("vault", '{"ok":1}', { force: true })).resolves.toBe(true);

    expect(bucket.objects.get("snapshots/vault/latest.json")).toBe('{"ok":1}');
    const stamped = [...bucket.objects.keys()].filter(
      (key) => key.startsWith("snapshots/vault/") && key !== "snapshots/vault/latest.json",
    );
    expect(stamped).toHaveLength(1);
    expect(stamped[0]).toMatch(/^snapshots\/vault\/\d{4}-\d{2}-\d{2}T.*\.json$/);
  });

  it("se limita a un respaldo cada 10 minutos (sin force)", async () => {
    const bucket = makeBucket();
    setEnv({ IMPOSTER_R2: bucket });
    await backupSnapshot("vault", "uno", { force: true });
    await expect(backupSnapshot("vault", "dos")).resolves.toBe(false);
    expect(bucket.objects.get("snapshots/vault/latest.json")).toBe("uno");
  });

  it("un fallo de R2 no lanza ni rompe la app", async () => {
    setEnv({ IMPOSTER_R2: makeBucket(true) });
    await expect(backupSnapshot("vault", "{}", { force: true })).resolves.toBe(false);
  });
});
