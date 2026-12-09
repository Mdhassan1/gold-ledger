import { CustomerImageRow, getStore, withTransaction } from '../database/webStore';
import { AppError } from '../utils/errors';
import { nowIso, todayISODate } from '../utils/dateUtils';
import { createId } from '../utils/ids';
import { downloadFile, webFileStore } from './fileStore';
import { decryptBackupEnvelope, encryptBackupPayload } from './backupCrypto';
import { summarizeBackup, validateBackupPayload } from './backupFormat';

const APP_VERSION = '1.0.0';

function extensionFromName(name: string): string {
  if (!name || !String(name).includes('.')) return '.jpg';
  return String(name).slice(String(name).lastIndexOf('.'));
}

export async function buildBackupPayload() {
  const db = getStore();
  const images: Array<{
    id: string;
    customer_id: string;
    image_name: string;
    image_date: string;
    mime_type: string | null;
    created_at: string;
    extension: string;
    dataBase64: string;
  }> = [];
  const warnings: string[] = [];

  for (const row of db.customer_images) {
    const dataBase64 = await webFileStore.readBase64(row.local_uri);
    if (!dataBase64) {
      warnings.push(`Missing image file for ${row.image_name}.`);
      continue;
    }
    images.push({
      id: row.id,
      customer_id: row.customer_id,
      image_name: row.image_name,
      image_date: row.image_date,
      mime_type: row.mime_type,
      created_at: row.created_at,
      extension: extensionFromName(row.local_uri),
      dataBase64,
    });
  }

  return validateBackupPayload({
    format: 'goldledger-backup',
    version: 1,
    encrypted: false,
    createdAt: nowIso(),
    appVersion: APP_VERSION,
    tables: {
      customers: db.customers,
      income_transactions: db.income_transactions,
      advance_transactions: db.advance_transactions,
      gold_conversions: db.gold_conversions,
      gold_ledger: db.gold_ledger,
      gold_movements: db.gold_movements,
      customer_images: images.map(({ dataBase64, extension, ...row }) => row),
      app_settings: db.app_settings,
    },
    images,
    warnings,
  });
}

export async function encodeBackup(payload: unknown, password?: string, iterations?: number) {
  if (password) {
    return encryptBackupPayload(payload, password, iterations);
  }
  return payload;
}

export async function decodeBackupText(text: string, password?: string) {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new AppError('INVALID_BACKUP', 'The selected file is not a GoldLedger backup.');
  }
  if (parsed && parsed.encrypted === true) {
    const payload = await decryptBackupEnvelope(parsed, password);
    return validateBackupPayload(payload);
  }
  return validateBackupPayload(parsed);
}

export async function restoreBackupPayload(payload: ReturnType<typeof validateBackupPayload>) {
  const valid = validateBackupPayload(payload);
  const db = getStore();
  const oldUris = db.customer_images.map((row) => row.local_uri).filter(Boolean);
  const written: string[] = [];
  const imageRows: CustomerImageRow[] = [];
  const batch = createId();

  try {
    for (const image of valid.images) {
      const stored = await webFileStore.writeBase64({
        customerId: image.customer_id,
        imageId: `${image.id}-${batch}`,
        extension: image.extension || '.jpg',
        base64: image.dataBase64,
        mimeType: image.mime_type,
      });
      written.push(stored.uri);
      imageRows.push({
        id: image.id,
        customer_id: image.customer_id,
        image_name: image.image_name,
        image_date: image.image_date,
        local_uri: stored.uri,
        mime_type: image.mime_type || stored.mimeType || null,
        created_at: image.created_at,
      });
    }

    await withTransaction((tx) => {
      tx.customers = [...valid.tables.customers];
      tx.gold_conversions = [...valid.tables.gold_conversions];
      tx.income_transactions = [...valid.tables.income_transactions];
      tx.advance_transactions = [...valid.tables.advance_transactions];
      tx.gold_ledger = [...valid.tables.gold_ledger];
      tx.gold_movements = [...(valid.tables.gold_movements || [])];
      tx.customer_images = imageRows;
      tx.app_settings = [...valid.tables.app_settings];
    });
  } catch (error) {
    await Promise.all(written.map((uri) => webFileStore.delete(uri)));
    throw error;
  }

  const kept = new Set(written);
  await Promise.all(oldUris.filter((uri) => !kept.has(uri)).map((uri) => webFileStore.delete(uri)));
  return summarizeBackup(valid);
}

export async function shareBackup(password?: string) {
  const payload = await buildBackupPayload();
  const encoded = await encodeBackup(payload, password);
  const filename = `GoldLedger-Backup-${todayISODate()}.goldledger`;
  downloadFile(filename, JSON.stringify(encoded), 'application/octet-stream');
  return { filename, summary: summarizeBackup(payload), encrypted: Boolean(password) };
}

export { summarizeBackup };
