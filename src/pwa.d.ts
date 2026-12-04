declare module "virtual:pwa-register" {
  export interface RegisterSWOptions {
    immediate?: boolean;
    /** Called when a new service worker has taken control. The page is not reloaded. */
    onNeedReload?: () => void;
    onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
  }
  export function registerSW(options?: RegisterSWOptions): (reloadPage?: boolean) => Promise<void>;
}
