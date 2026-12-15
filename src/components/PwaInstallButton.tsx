import { useState, useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';
import { getPwaInstallGuide, installMethod, requestInstallation, subscribeInstall } from '../lib/pwa';
import type { PwaInstallGuide } from '../lib/pwa';
import { useLanguage } from '../contexts/LanguageContext';
import ModalSheet from './ui/ModalSheet';

const guides: Record<PwaInstallGuide, { id: string[]; en: string[] }> = {
  ios: {
    id: [
      'Buka menu Bagikan, lalu pilih Tambah ke Layar Utama. Jika pilihan itu tidak tersedia, buka KINDO di Safari dan coba lagi.',
      'Aktifkan Buka sebagai App Web jika pilihan tersebut tampil, lalu ketuk Tambah.',
    ],
    en: [
      'Open Share and choose Add to Home Screen. If that option is missing, open KINDO in Safari and try again.',
      'Turn on Open as Web App if shown, then tap Add.',
    ],
  },
  android: {
    id: ['Buka menu browser dan pilih Instal aplikasi atau Tambahkan ke layar utama jika tersedia.', 'Ikuti konfirmasi dari browser. Jika menu hanya menawarkan pintasan, ikon akan membuka KINDO melalui browser.'],
    en: ['Open the browser menu and choose Install app or Add to Home screen if available.', 'Follow the browser confirmation. If it offers a shortcut, the icon will open KINDO in the browser.'],
  },
  'firefox-android': {
    id: ['Ketuk menu tiga titik Firefox dan pilih Instal atau Tambahkan aplikasi ke layar utama.', 'Pilih Tambahkan otomatis atau tempatkan ikon di layar utama.'],
    en: ['Tap the Firefox three-dot menu and choose Install or Add app to Home screen.', 'Choose Add automatically or place the icon on your Home screen.'],
  },
  samsung: {
    id: ['Ketuk ikon tambah di bilah alamat jika tersedia, atau buka menu Samsung Internet dan pilih Tambahkan halaman ke → Layar depan.', 'Konfirmasi untuk menambahkan ikon KINDO.'],
    en: ['Tap the add icon in the address bar if available, or open the Samsung Internet menu and choose Add page to → Home screen.', 'Confirm to add the KINDO icon.'],
  },
  'safari-mac': {
    id: ['Di Safari, pilih File → Add to Dock (Tambahkan ke Dock).', 'Konfirmasi untuk membuka KINDO dari Dock. Fitur ini tersedia mulai macOS Sonoma.'],
    en: ['In Safari, choose File → Add to Dock.', 'Confirm to open KINDO from the Dock. This feature is available starting with macOS Sonoma.'],
  },
  'firefox-windows': {
    id: ['Di jendela Firefox biasa, klik ikon aplikasi web di bilah alamat jika tersedia.', 'Buka KINDO dari taskbar atau menu Start. Ketersediaan ikon bergantung pada versi Firefox dan sumber instalasinya.'],
    en: ['In a regular Firefox window, click the web apps icon in the address bar if available.', 'Open KINDO from the taskbar or Start menu. Icon availability depends on your Firefox version and where you installed it.'],
  },
  edge: {
    id: ['Pilih ikon pemasangan di bilah alamat atau buka menu Edge → Alat lainnya → Aplikasi.', 'Pilih Instal situs ini sebagai aplikasi, lalu konfirmasi.'],
    en: ['Select the install icon in the address bar or open the Edge menu → More tools → Apps.', 'Choose Install this site as an app and confirm.'],
  },
  chromium: {
    id: ['Cari ikon pemasangan di bilah alamat atau opsi Instal halaman sebagai aplikasi di menu browser. Di Chrome, cek bagian Transmisikan, simpan, dan bagikan.', 'Jika menu hanya menyediakan pintasan, gunakan pilihan itu untuk membuka KINDO lewat browser.'],
    en: ['Look for the install icon in the address bar or Install page as app in the browser menu. In Chrome, check Cast, save, and share.', 'If the menu offers a shortcut, use it to open KINDO in the browser.'],
  },
  'in-app': {
    id: ['Buka menu aplikasi yang menampilkan halaman ini, lalu pilih Buka di browser. Jika pilihan itu tidak ada, salin tautan KINDO dan buka di browser utama perangkat.', 'Di browser tersebut, buka kembali Pasang KINDO.'],
    en: ['Open the menu of the app showing this page and choose Open in browser. If that option is missing, copy the KINDO link into your device’s main browser.', 'Choose Install KINDO again in that browser.'],
  },
  insecure: {
    id: ['Buka KINDO melalui alamat HTTPS untuk mengaktifkan pemasangan dan halaman offline.'],
    en: ['Open KINDO over HTTPS to enable installation and the offline page.'],
  },
  generic: {
    id: ['Periksa menu browser untuk opsi Instal aplikasi atau buat pintasan. Jika opsi tersebut tidak tersedia, simpan KINDO sebagai bookmark dan buka dari browser.'],
    en: ['Check the browser menu for an install or shortcut option. If neither is available, bookmark KINDO and open it in the browser.'],
  },
};

export default function PwaInstallButton() {
  const { language } = useLanguage();
  const en = language === 'en';
  const method = useSyncExternalStore(subscribeInstall, installMethod, () => null);
  const [help, setHelp] = useState<PwaInstallGuide | null>(null);
  const [prompting, setPrompting] = useState(false);
  const title = en ? 'Install KINDO' : 'Pasang KINDO';

  async function install() {
    if (!method || prompting) return;
    if (method !== 'native') {
      setHelp(method);
      return;
    }
    setPrompting(true);
    try {
      await requestInstallation();
    } catch {
      setHelp(getPwaInstallGuide(navigator, window.isSecureContext));
    } finally {
      setPrompting(false);
    }
  }

  const steps = help ? guides[help][en ? 'en' : 'id'] : [];
  const installFromHome = (help === 'safari-mac' || help === 'firefox-windows') &&
    window.location.pathname !== '/';

  return (
    <>
      {method && (
        <button type="button" onClick={install} disabled={prompting}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-50 px-3 text-sm font-bold text-teal-800 hover:bg-teal-100 disabled:opacity-60">
          <Download size={16} aria-hidden="true" />{title}
        </button>
      )}
      <ModalSheet open={help !== null && method !== null} onClose={() => setHelp(null)} title={title}>
        {installFromHome && (
          <a href="/" target="_blank" rel="noopener noreferrer" className="mb-3 inline-flex min-h-11 items-center font-semibold text-teal-700 underline dark:text-teal-300">
            {en ? 'Open the home page in a new tab' : 'Buka beranda di tab baru'}
          </a>
        )}
        {steps.length === 1 ? <p>{steps[0]}</p> : (
          <ol className="list-decimal space-y-2 ps-5">
            {steps.map(step => <li key={step}>{step}</li>)}
          </ol>
        )}
      </ModalSheet>
    </>
  );
}
