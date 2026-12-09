import { Directory, File, Paths } from 'expo-file-system';
import { base64ToBytes } from '../utils/base64';

function extensionOf(fileName, sourceUri, mimeType) {
  const candidates = [fileName, sourceUri];
  for (const candidate of candidates) {
    if (candidate && String(candidate).includes('.')) {
      const ext = String(candidate).slice(String(candidate).lastIndexOf('.')).split('?')[0];
      if (/^\.[a-zA-Z0-9]{1,6}$/.test(ext)) return ext.toLowerCase();
    }
  }
  if (mimeType && String(mimeType).includes('png')) return '.png';
  if (mimeType && String(mimeType).includes('webp')) return '.webp';
  return '.jpg';
}

function customerGalleryDir(customerId) {
  const dir = new Directory(Paths.document, 'customer-gallery', String(customerId));
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export const expoFileStore = {
  async saveFromUri({ customerId, imageId, sourceUri, mimeType, fileName }) {
    const ext = extensionOf(fileName, sourceUri, mimeType);
    const dir = customerGalleryDir(customerId);
    const dest = new File(dir, `${imageId}${ext}`);
    const source = new File(String(sourceUri));
    await source.copy(dest);
    return {
      uri: dest.uri,
      mimeType: mimeType || (ext === '.png' ? 'image/png' : 'image/jpeg'),
      extension: ext,
    };
  },

  async writeBase64({ customerId, imageId, extension = '.jpg', base64, mimeType, fileName }) {
    const dir = customerGalleryDir(customerId);
    const name = fileName || `${imageId}${extension}`;
    const dest = new File(dir, name);
    await dest.write(base64ToBytes(base64));
    return {
      uri: dest.uri,
      mimeType: mimeType || 'image/jpeg',
    };
  },

  async delete(uri) {
    if (!uri) return;
    try {
      const file = new File(String(uri));
      if (file.exists) {
        file.delete();
      }
    } catch {
      // ignore missing file during cleanup
    }
  },

  async readBase64(uri) {
    if (!uri) return null;
    try {
      const file = new File(String(uri));
      if (!file.exists) return null;
      return await file.base64();
    } catch {
      return null;
    }
  },

  async size(uri) {
    if (!uri) return 0;
    try {
      const file = new File(String(uri));
      if (!file.exists) return 0;
      return Number(file.size || 0);
    } catch {
      return 0;
    }
  },

  exists(uri) {
    if (!uri) return false;
    try {
      return new File(String(uri)).exists;
    } catch {
      return false;
    }
  },

  async writeTextFile(filename, contents) {
    const file = new File(Paths.cache, filename);
    await file.write(String(contents));
    return file.uri;
  },

  async readTextFile(uri) {
    const file = new File(String(uri));
    return await file.text();
  },
};
