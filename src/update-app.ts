/** Shown in the app menu. Matches the service-worker cache generation. */
export const APP_VERSION = "2";

export interface AppUpdateClient {
  getRegistration(): Promise<ServiceWorkerRegistration | null>;
  /**
   * Check the service worker script. Resolves true when a new worker is found.
   * The listener for that has to be in place before the check starts.
   */
  update(registration: ServiceWorkerRegistration): Promise<boolean>;
  cacheKeys(): Promise<string[]>;
  deleteCache(key: string): Promise<void>;
  skipWaiting(worker: ServiceWorker): void;
  unregister(registration: ServiceWorkerRegistration): Promise<void>;
  /** One-shot flag so the next page can say it updated. Not localStorage. */
  rememberUpdate(): void;
  reload(): void;
}

/**
 * Check for a new GitHub Pages build and, when one is waiting (or the player
 * already saw the update banner), drop this app's Cache Storage entries,
 * activate the waiting worker, unregister, and reload.
 *
 * Does not read or write localStorage or IndexedDB, so an in-progress game stays.
 * When nothing newer is available, caches are left in place and the page stays put.
 */
export async function refreshInstalledApp(
  client: AppUpdateClient,
  force: boolean,
): Promise<"current" | "reload"> {
  const registration = await client.getRegistration();
  const incoming = registration ? await client.update(registration) : false;
  if (!force && !incoming) return "current";

  const keys = await client.cacheKeys();
  const own = keys.filter((key) => key.toLowerCase().includes("scrabble"));
  await Promise.all(own.map((key) => client.deleteCache(key)));

  if (registration) {
    const worker = registration.waiting ?? registration.installing;
    if (worker) client.skipWaiting(worker);
    await client.unregister(registration);
  }
  client.rememberUpdate();
  client.reload();
  return "reload";
}
