export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Registers the KINDO Progressive Web App service worker in supported browsers.
 * Skips registration in Vite dev mode unless explicitly enabled to avoid HMR cache conflicts.
 */
export async function registerKindoServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  const isProd = Boolean((import.meta as any).env?.PROD);
  const forceSw = (import.meta as any).env?.VITE_ENABLE_DEV_SW === 'true';
  if (!isProd && !forceSw) return null;

  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return reg;
  } catch {
    return null;
  }
}

export function isRunningStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );
}
