import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';
import type { ChatAttachmentType } from '../types';

export const MAX_IMAGE_OR_PDF_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_AUDIO_BYTES = 3 * 1024 * 1024; // 3 MB

export const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const ALLOWED_PDF_MIMES = new Set(['application/pdf']);
export const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-m4a',
]);

export interface ChatAttachmentValidation {
  ok: boolean;
  type?: ChatAttachmentType;
  normalizedMime?: string;
  errorId?: string;
  errorEn?: string;
}

export function normalizeMimeType(mime: string): string {
  return mime.split(';')[0].trim().toLowerCase();
}

export function sanitizeStorageFileName(fileName: string): string {
  const cleaned = fileName
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
  return cleaned || 'attachment';
}

export function validateChatAttachment(file: {
  name: string;
  type: string;
  size: number;
}): ChatAttachmentValidation {
  const mime = normalizeMimeType(file.type || '');
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      errorId: 'File kosong atau tidak valid.',
      errorEn: 'File is empty or invalid.',
    };
  }

  if (ALLOWED_IMAGE_MIMES.has(mime)) {
    if (file.size > MAX_IMAGE_OR_PDF_BYTES) {
      return {
        ok: false,
        errorId: 'Ukuran gambar maksimal 5 MB.',
        errorEn: 'Image size must not exceed 5 MB.',
      };
    }
    return { ok: true, type: 'image', normalizedMime: mime };
  }

  if (ALLOWED_PDF_MIMES.has(mime)) {
    if (file.size > MAX_IMAGE_OR_PDF_BYTES) {
      return {
        ok: false,
        errorId: 'Ukuran dokumen PDF maksimal 5 MB.',
        errorEn: 'PDF document size must not exceed 5 MB.',
      };
    }
    return { ok: true, type: 'pdf', normalizedMime: mime };
  }

  if (ALLOWED_AUDIO_MIMES.has(mime)) {
    if (file.size > MAX_AUDIO_BYTES) {
      return {
        ok: false,
        errorId: 'Ukuran pesan suara maksimal 3 MB.',
        errorEn: 'Voice note size must not exceed 3 MB.',
      };
    }
    return { ok: true, type: 'audio', normalizedMime: mime };
  }

  return {
    ok: false,
    errorId: 'Format file tidak didukung. Gunakan JPG, PNG, WEBP, PDF, atau audio.',
    errorEn: 'Unsupported file format. Please use JPG, PNG, WEBP, PDF, or audio.',
  };
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const preferred = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const candidate of preferred) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return 'audio/webm';
}

export interface UploadedChatMedia {
  url: string;
  storagePath: string;
  fileName: string;
  type: ChatAttachmentType;
  mimeType: string;
  sizeBytes: number;
}

/**
 * Uploads an image, PDF, or recorded voice blob into Firebase Storage under
 * `consultations/{chatId}/{senderUid}/{timestamp}_{sanitizedName}`.
 */
export async function uploadConsultationMedia(params: {
  chatId: string;
  senderUid: string;
  file: Blob;
  fileName: string;
  mimeType: string;
}): Promise<UploadedChatMedia> {
  const validation = validateChatAttachment({
    name: params.fileName,
    type: params.mimeType,
    size: params.file.size,
  });
  if (!validation.ok || !validation.type || !validation.normalizedMime) {
    throw new Error(validation.errorId || 'File tidak valid');
  }

  const safeName = sanitizeStorageFileName(params.fileName);
  const storagePath = `consultations/${params.chatId}/${params.senderUid}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, params.file, {
    contentType: validation.normalizedMime,
    customMetadata: {
      chatId: params.chatId,
      senderUid: params.senderUid,
      attachmentType: validation.type,
    },
  });

  const url = await getDownloadURL(storageRef);
  return {
    url,
    storagePath,
    fileName: safeName,
    type: validation.type,
    mimeType: validation.normalizedMime,
    sizeBytes: params.file.size,
  };
}
