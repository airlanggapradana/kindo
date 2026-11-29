/// <reference types="vite/client" />
/// <reference types="@types/google.maps" />

interface ImportMetaEnv {
  readonly VITE_QUICK_LOGIN_PASIEN_EMAIL?: string;
  readonly VITE_QUICK_LOGIN_PASIEN_PASSWORD?: string;
  readonly VITE_QUICK_LOGIN_NAKES_EMAIL?: string;
  readonly VITE_QUICK_LOGIN_NAKES_PASSWORD?: string;
  readonly VITE_QUICK_LOGIN_ADMIN_EMAIL?: string;
  readonly VITE_QUICK_LOGIN_ADMIN_PASSWORD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
