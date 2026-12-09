import fs from 'fs';
import os from 'os';
import path from 'path';
import type { RequestHandler } from 'express';
import { getApps, initializeApp, applicationDefault, cert, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import config from '../../firebase-applet-config.json';

const APP_NAME = 'kindo-server';
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || config.projectId;
const DATABASE_ID = (config as { firestoreDatabaseId?: string }).firestoreDatabaseId || '(default)';
const STORAGE_BUCKET = (config as { storageBucket?: string }).storageBucket || `${PROJECT_ID}.firebasestorage.app`;
const DEFAULT_LOCAL_SA_PATH = path.resolve(process.cwd(), '.local', 'firebase-service-account.json');

function getDefaultGcloudAdcPath(): string {
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'gcloud', 'application_default_credentials.json');
  }
  return path.join(os.homedir(), '.config', 'gcloud', 'application_default_credentials.json');
}

function resolveCredentialFilePath(): string | null {
  const envPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (envPath) {
    const resolved = path.isAbsolute(envPath) ? envPath : path.resolve(process.cwd(), envPath);
    if (fs.existsSync(resolved)) return resolved;
    return null;
  }
  if (fs.existsSync(DEFAULT_LOCAL_SA_PATH)) return DEFAULT_LOCAL_SA_PATH;
  const gcloudAdc = getDefaultGcloudAdcPath();
  if (fs.existsSync(gcloudAdc)) return gcloudAdc;
  return null;
}

function parseServiceAccountJson(raw: string): ServiceAccount | null {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.private_key === 'string' && typeof parsed.client_email === 'string') {
      return parsed as ServiceAccount;
    }
    return null;
  } catch {
    return null;
  }
}

export function hasAdminSdkCredentials(): boolean {
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
    return Boolean(parseServiceAccountJson(process.env.FIREBASE_SERVICE_ACCOUNT_JSON));
  }
  if (resolveCredentialFilePath()) return true;
  return Boolean(process.env.FIREBASE_CONFIG || process.env.K_SERVICE);
}

export function getAdminApp() {
  const existing = getApps().find((a) => a.name === APP_NAME);
  if (existing) return existing;

  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (inlineJson) {
    const sa = parseServiceAccountJson(inlineJson);
    if (sa) {
      return initializeApp({ credential: cert(sa), projectId: PROJECT_ID }, APP_NAME);
    }
  }

  const filePath = resolveCredentialFilePath();
  if (filePath) {
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const sa = parseServiceAccountJson(raw);
      if (sa) {
        return initializeApp({ credential: cert(sa), projectId: PROJECT_ID }, APP_NAME);
      }
      // Authorized user ADC file (e.g. gcloud application_default_credentials.json)
      if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = filePath;
      }
      return initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID }, APP_NAME);
    } catch {
      // Fall through to ADC / projectId-only
    }
  }

  if (process.env.FIREBASE_CONFIG || process.env.K_SERVICE) {
    try {
      return initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID }, APP_NAME);
    } catch {
      // Fall through to projectId-only init for verifyIdToken compatibility
    }
  }

  return initializeApp({ projectId: PROJECT_ID }, APP_NAME);
}

export function getAdminAuth() {
  return getAuth(getAdminApp());
}

export function getAdminDb() {
  const app = getAdminApp();
  return DATABASE_ID && DATABASE_ID !== '(default)'
    ? getFirestore(app, DATABASE_ID)
    : getFirestore(app);
}

export async function deleteAdminStorageFiles(paths: string[]): Promise<number> {
  if (!paths.length || !hasAdminSdkCredentials()) return 0;
  try {
    const bucket = getStorage(getAdminApp()).bucket(STORAGE_BUCKET);
    let deleted = 0;
    await Promise.allSettled(
      paths.map(async (p) => {
        if (!p || !p.startsWith('consultations/')) return;
        await bucket.file(p).delete({ ignoreNotFound: true });
        deleted += 1;
      }),
    );
    return deleted;
  } catch {
    return 0;
  }
}

async function verifyAdminViaFirestoreRest(uid: string, bearerToken: string): Promise<boolean> {
  const dbSegment = encodeURIComponent(DATABASE_ID);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(PROJECT_ID)}/databases/${dbSegment}/documents/users/${encodeURIComponent(uid)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${bearerToken}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return false;
  const doc = (await res.json()) as { fields?: { role?: { stringValue?: string } } };
  return doc?.fields?.role?.stringValue === 'admin';
}

export async function isUidAdmin(uid: string, bearerToken?: string): Promise<boolean> {
  if (hasAdminSdkCredentials()) {
    try {
      const snap = await getAdminDb().collection('users').doc(uid).get();
      return snap.exists && snap.get('role') === 'admin' && (snap.get('status') ?? 'active') === 'active';
    } catch {
      // Use the current caller's token if the SDK reader is unavailable.
    }
  }
  return bearerToken ? verifyAdminViaFirestoreRest(uid, bearerToken).catch(() => false) : false;
}

export function createRequireAdmin(checker: (uid: string, token?: string) => Promise<boolean> = isUidAdmin): RequestHandler {
  return async (req, res, next) => {
    const uid = res.locals.uid as string | undefined;
    if (!uid) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    const token = req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1];
    try {
      const ok = await checker(uid, token);
      if (!ok) {
        res.status(403).json({ error: 'Akses ditolak. Hanya administrator yang diizinkan.' });
        return;
      }
      next();
    } catch {
      res.status(503).json({ error: 'Gagal memverifikasi hak akses administrator.' });
    }
  };
}

export const requireAdmin = createRequireAdmin();
