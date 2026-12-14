export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PwaInstallGuide =
  | 'ios'
  | 'android'
  | 'firefox-android'
  | 'samsung'
  | 'safari-mac'
  | 'firefox-windows'
  | 'edge'
  | 'chromium'
  | 'in-app'
  | 'insecure'
  | 'generic';

let installPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());
const standaloneQuery = '(display-mode: standalone)';

// Capture the one-shot browser event even while routing and authentication initialize.
export function observePwaInstallation() {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installed = false;
    installPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    installPrompt = null;
    notify();
  });
  const display = window.matchMedia?.(standaloneQuery);
  if (display?.addEventListener) display.addEventListener('change', notify);
  else display?.addListener?.(notify);
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Browser identification only selects help text. The native event determines
// whether KINDO can open the browser's install dialog.
export function getPwaInstallGuide(
  { userAgent, platform, maxTouchPoints }: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'>,
  secure: boolean,
): PwaInstallGuide {
  if (!secure) return 'insecure';
  if (/\bwv\b|FBAN|FBAV|Instagram|\bLine\/|TikTok|\bGSA\//i.test(userAgent)) return 'in-app';
  if (/iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(userAgent)) {
    if (/Firefox\//.test(userAgent)) return 'firefox-android';
    if (/SamsungBrowser\//.test(userAgent)) return 'samsung';
    return 'android';
  }
  const firefoxVersion = userAgent.match(/Firefox\/(\d+)/);
  if (firefoxVersion) {
    return /Windows/.test(userAgent) && Number(firefoxVersion[1]) >= 143 ? 'firefox-windows' : 'generic';
  }
  if (/Edg\//.test(userAgent)) return 'edge';
  if (/Chrome\/|Chromium\/|OPR\//.test(userAgent)) return 'chromium';
  const safariVersion = userAgent.match(/Version\/(\d+).*Safari\//);
  if (/Macintosh/.test(userAgent) && safariVersion && Number(safariVersion[1]) >= 17) return 'safari-mac';
  return 'generic';
}

export function installMethod(): 'native' | PwaInstallGuide | null {
  if (typeof window === 'undefined' || installed || isRunningStandalonePwa()) return null;
  if (installPrompt && window.isSecureContext) return 'native';
  return getPwaInstallGuide(navigator, window.isSecureContext);
}

export async function requestInstallation() {
  const prompt = installPrompt;
  if (!prompt) return;
  installPrompt = null;
  notify();
  await prompt.prompt();
  await prompt.userChoice;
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
    window.matchMedia?.(standaloneQuery).matches ||
    (window.navigator as any).standalone === true
  );
}
