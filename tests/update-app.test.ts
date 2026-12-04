import { describe, expect, it } from "vitest";
import { APP_VERSION, refreshInstalledApp, type AppUpdateClient } from "../src/update-app";

function client(partial: Partial<AppUpdateClient> & Pick<AppUpdateClient, "getRegistration">): {
  client: AppUpdateClient;
  deleted: string[];
  skipped: ServiceWorker[];
  unregistered: number;
  reloaded: number;
  remembered: number;
  updated: number;
} {
  const deleted: string[] = [];
  const skipped: ServiceWorker[] = [];
  const record = { unregistered: 0, reloaded: 0, remembered: 0, updated: 0 };
  return {
    client: {
      update: async () => {
        record.updated += 1;
        return false;
      },
      cacheKeys: async () => ["scrabblet-v2-precache", "chesspractise-v5-precache", "scrabble-runtime"],
      deleteCache: async (key) => {
        deleted.push(key);
      },
      skipWaiting: (worker) => {
        skipped.push(worker);
      },
      unregister: async () => {
        record.unregistered += 1;
      },
      rememberUpdate: () => {
        record.remembered += 1;
      },
      reload: () => {
        record.reloaded += 1;
      },
      ...partial,
    },
    deleted,
    skipped,
    ...record,
    get unregistered() {
      return record.unregistered;
    },
    get reloaded() {
      return record.reloaded;
    },
    get remembered() {
      return record.remembered;
    },
    get updated() {
      return record.updated;
    },
  };
}

describe("refreshInstalledApp", () => {
  it("labels the installed generation", () => {
    expect(APP_VERSION).toBe("2");
  });

  it("reports the current build and leaves caches alone when nothing is waiting", async () => {
    const harness = client({
      getRegistration: async () => ({ waiting: null, installing: null }) as ServiceWorkerRegistration,
    });
    const storage = { scrabblet: '{"board":[]}' };
    const result = await refreshInstalledApp(harness.client, false);
    expect(result).toBe("current");
    expect(harness.updated).toBe(1);
    expect(harness.deleted).toEqual([]);
    expect(harness.reloaded).toBe(0);
    expect(harness.unregistered).toBe(0);
    expect(storage.scrabblet).toBe('{"board":[]}');
  });

  it("clears only this app's caches, skips waiting, and reloads when a worker is incoming", async () => {
    const worker = { state: "installed" } as ServiceWorker;
    const harness = client({
      getRegistration: async () =>
        ({ waiting: worker, installing: null }) as ServiceWorkerRegistration,
      update: async () => true,
    });
    const result = await refreshInstalledApp(harness.client, false);
    expect(result).toBe("reload");
    expect(harness.deleted).toEqual(["scrabblet-v2-precache", "scrabble-runtime"]);
    expect(harness.skipped).toEqual([worker]);
    expect(harness.unregistered).toBe(1);
    expect(harness.remembered).toBe(1);
    expect(harness.reloaded).toBe(1);
  });

  it("reloads when the player already saw the update banner, even if the worker has activated", async () => {
    const harness = client({
      getRegistration: async () => ({ waiting: null, installing: null }) as ServiceWorkerRegistration,
    });
    const result = await refreshInstalledApp(harness.client, true);
    expect(result).toBe("reload");
    expect(harness.deleted).toEqual(["scrabblet-v2-precache", "scrabble-runtime"]);
    expect(harness.reloaded).toBe(1);
  });

  it("still reloads with no service worker when the banner asked for a refresh", async () => {
    const harness = client({
      getRegistration: async () => null,
    });
    const result = await refreshInstalledApp(harness.client, true);
    expect(result).toBe("reload");
    expect(harness.updated).toBe(0);
    expect(harness.unregistered).toBe(0);
    expect(harness.reloaded).toBe(1);
  });
});
