import { AppError } from '../utils/errors';
import { bytesToBase64 } from '../utils/base64';

const FILES_STORAGE_KEY = 'goldledger_files_v1';

interface StoredFileEntry {
  base64: string;
  mimeType: string;
}

let fileCache: Record<string, StoredFileEntry> | null = null;

function loadFiles(): Record<string, StoredFileEntry> {
  if (fileCache) return fileCache;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(FILES_STORAGE_KEY) : null;
    fileCache = raw ? (JSON.parse(raw) as Record<string, StoredFileEntry>) : {};
  } catch {
    fileCache = {};
  }
  return fileCache;
}

function saveFiles(files: Record<string, StoredFileEntry>): void {
  fileCache = files;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(files));
    }
  } catch {
    throw new AppError('STORAGE_FULL', 'Browser storage is full. Remove old photos or export a backup.');
  }
}

function extensionFromMime(mimeType?: string | null, fileName?: string | null): string {
  if (fileName && fileName.includes('.')) {
    return fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  }
  if (mimeType === 'image/png') return '.png';
  if (mimeType === 'image/webp') return '.webp';
  return '.jpg';
}

function dataUrlToParts(dataUrl: string): { mimeType: string; base64: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    throw new AppError('INVALID_IMAGE', 'Could not read the selected image.');
  }
  return { mimeType: match[1], base64: match[2] };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new AppError('INVALID_IMAGE', 'Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

export function downloadFile(filename: string, content: string | Uint8Array, mimeType: string): void {
  const blobPart: BlobPart = content instanceof Uint8Array ? content.slice().buffer : content;
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const webFileStore = {
  async saveFromDataUrl({
    customerId,
    imageId,
    dataUrl,
    mimeType,
    fileName,
  }: {
    customerId: string;
    imageId: string;
    dataUrl: string;
    mimeType?: string | null;
    fileName?: string | null;
  }) {
    const parts = dataUrlToParts(dataUrl);
    const resolvedMime = mimeType || parts.mimeType || 'image/jpeg';
    const ext = extensionFromMime(resolvedMime, fileName);
    const uri = `glfile://${customerId}/${imageId}${ext}`;
    const files = { ...loadFiles() };
    files[uri] = { base64: parts.base64, mimeType: resolvedMime };
    saveFiles(files);
    return { uri, mimeType: resolvedMime };
  },

  async writeBase64({
    customerId,
    imageId,
    extension,
    base64,
    mimeType,
  }: {
    customerId: string;
    imageId: string;
    extension?: string;
    base64: string;
    mimeType?: string | null;
  }) {
    const ext = extension || '.jpg';
    const resolvedMime = mimeType || (ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg');
    const uri = `glfile://${customerId}/${imageId}${ext}`;
    const files = { ...loadFiles() };
    files[uri] = { base64, mimeType: resolvedMime };
    saveFiles(files);
    return { uri, mimeType: resolvedMime };
  },

  async readBase64(uri: string): Promise<string | null> {
    const entry = loadFiles()[uri];
    return entry ? entry.base64 : null;
  },

  getDisplayUrl(uri: string): string | null {
    if (!uri) return null;
    if (uri.startsWith('data:')) return uri;
    const entry = loadFiles()[uri];
    if (!entry) return null;
    return `data:${entry.mimeType};base64,${entry.base64}`;
  },

  async delete(uri: string): Promise<void> {
    if (!uri) return;
    const files = { ...loadFiles() };
    if (files[uri]) {
      delete files[uri];
      saveFiles(files);
    }
  },

  async size(uri: string): Promise<number> {
    const entry = loadFiles()[uri];
    if (!entry) return 0;
    return Math.floor((entry.base64.length * 3) / 4);
  },

  async saveBytes(filename: string, bytes: Uint8Array, mimeType: string) {
    const base64 = bytesToBase64(bytes);
    downloadFile(filename, bytes, mimeType);
    return base64;
  },
};
