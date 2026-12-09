import { getDatabase } from '../database/connection';
import { AppError } from '../utils/errors';
import { nowIso, todayISODate } from '../utils/dateUtils';
import { createId } from '../utils/ids';
import { getFileStore } from './fileStore';
import { decryptBackupEnvelope, encryptBackupPayload } from './backupCrypto';
import { summarizeBackup, validateBackupPayload } from './backupFormat';

const APP_VERSION = '1.0.0';

function extensionFromName(name) {
  if (!name || !String(name).includes('.')) return '.jpg';
  return String(name).slice(String(name).lastIndexOf('.'));
}

export async function buildBackupPayload() {
  const db = getDatabase();
  const fileStore = getFileStore();
  const [
    customers,
    income_transactions,
    advance_transactions,
    gold_conversions,
    gold_ledger,
    gold_movements,
    rawImages,
    app_settings,
  ] = await Promise.all([
    db.all('SELECT * FROM customers'),
    db.all('SELECT * FROM income_transactions'),
    db.all('SELECT * FROM advance_transactions'),
    db.all('SELECT * FROM gold_conversions'),
    db.all('SELECT * FROM gold_ledger'),
    db.all('SELECT * FROM gold_movements'),
    db.all('SELECT * FROM customer_images'),
    db.all('SELECT * FROM app_settings'),
  ]);

  const images = [];
  const warnings = [];
  const customer_images = [];

  for (const row of rawImages) {
    const dataBase64 = await fileStore.readBase64(row.local_uri);
    if (!dataBase64) {
      warnings.push(`Missing image file for ${row.image_name}.`);
      continue;
    }
    customer_images.push({
      id: row.id,
      customer_id: row.customer_id,
      image_name: row.image_name,
      image_date: row.image_date,
      mime_type: row.mime_type,
      created_at: row.created_at,
    });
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
      customers,
      income_transactions,
      advance_transactions,
      gold_conversions,
      gold_ledger,
      gold_movements,
      customer_images,
      app_settings,
    },
    images,
    warnings,
  });
}

export async function encodeBackup(payload, password, iterations) {
  if (password) {
    return encryptBackupPayload(payload, password, iterations);
  }
  return payload;
}

export async function decodeBackupText(text, password) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AppError('INVALID_BACKUP', 'The selected file is not a GoldLedger backup.');
  }
  if (parsed && parsed.encrypted === true) {
    const payload = await decryptBackupEnvelope(parsed, password);
    return validateBackupPayload(payload);
  }
  return validateBackupPayload(parsed);
}

export async function restoreBackupPayload(payload) {
  const valid = validateBackupPayload(payload);
  const db = getDatabase();
  const fileStore = getFileStore();
  const existingImages = await db.all('SELECT local_uri FROM customer_images');
  const oldUris = existingImages.map((row) => row.local_uri).filter(Boolean);
  const written = [];
  const imageRows = [];
  const batch = createId();

  try {
    for (const image of valid.images) {
      const stored = await fileStore.writeBase64({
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

    await db.withTransaction(async (tx) => {
      await tx.exec(`
        DELETE FROM customer_images;
        DELETE FROM gold_movements;
        DELETE FROM gold_ledger;
        DELETE FROM advance_transactions;
        DELETE FROM income_transactions;
        DELETE FROM gold_conversions;
        DELETE FROM customers;
        DELETE FROM app_settings;
      `);

      for (const c of valid.tables.customers) {
        await tx.run(
          `INSERT INTO customers (
            id, name, phone, normalized_phone, address, notes, opening_gold_grams, created_at, updated_at, is_archived
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            c.id,
            c.name,
            c.phone ?? null,
            c.normalized_phone ?? null,
            c.address ?? null,
            c.notes ?? null,
            c.opening_gold_grams,
            c.created_at,
            c.updated_at,
            c.is_archived,
          ],
        );
      }

      for (const g of valid.tables.gold_conversions) {
        await tx.run(
          `INSERT INTO gold_conversions (
            id, customer_id, previous_balance_scaled, income_amount_paise, advance_amount_paise,
            total_amount_paise, gold_rate_paise_per_gram, converted_grams_scaled,
            new_balance_scaled, conversion_date, notes, created_at, reversed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            g.id,
            g.customer_id,
            g.previous_balance_scaled,
            g.income_amount_paise,
            g.advance_amount_paise,
            g.total_amount_paise,
            g.gold_rate_paise_per_gram,
            g.converted_grams_scaled,
            g.new_balance_scaled,
            g.conversion_date,
            g.notes ?? null,
            g.created_at,
            g.reversed_at ?? null,
          ],
        );
      }

      for (const i of valid.tables.income_transactions) {
        await tx.run(
          `INSERT INTO income_transactions (
            id, customer_id, amount_paise, payment_date, payment_method, notes, conversion_status, conversion_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            i.id,
            i.customer_id,
            i.amount_paise,
            i.payment_date,
            i.payment_method,
            i.notes ?? null,
            i.conversion_status,
            i.conversion_id ?? null,
            i.created_at,
          ],
        );
      }

      for (const a of valid.tables.advance_transactions) {
        await tx.run(
          `INSERT INTO advance_transactions (
            id, customer_id, transaction_type, amount_paise, transaction_date, conversion_id, payment_method, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            a.id,
            a.customer_id,
            a.transaction_type,
            a.amount_paise,
            a.transaction_date,
            a.conversion_id ?? null,
            a.payment_method ?? null,
            a.notes ?? null,
            a.created_at,
          ],
        );
      }

      for (const l of valid.tables.gold_ledger) {
        await tx.run(
          `INSERT INTO gold_ledger (
            id, customer_id, transaction_type, reference_id, grams_delta_scaled, balance_after_scaled, transaction_date, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            l.id,
            l.customer_id,
            l.transaction_type,
            l.reference_id ?? null,
            l.grams_delta_scaled,
            l.balance_after_scaled,
            l.transaction_date,
            l.created_at,
          ],
        );
      }

      for (const m of valid.tables.gold_movements || []) {
        await tx.run(
          `INSERT INTO gold_movements (
            id, customer_id, movement_type, mode, actual_grams_scaled, percentage_bps,
            credited_grams_scaled, previous_balance_scaled, new_balance_scaled,
            transaction_date, notes, created_at, reversed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            m.id,
            m.customer_id,
            m.movement_type,
            m.mode,
            m.actual_grams_scaled ?? null,
            m.percentage_bps ?? null,
            m.credited_grams_scaled,
            m.previous_balance_scaled,
            m.new_balance_scaled,
            m.transaction_date,
            m.notes ?? null,
            m.created_at,
            m.reversed_at ?? null,
          ],
        );
      }

      for (const img of imageRows) {
        await tx.run(
          `INSERT INTO customer_images (
            id, customer_id, image_name, image_date, local_uri, mime_type, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            img.id,
            img.customer_id,
            img.image_name,
            img.image_date,
            img.local_uri,
            img.mime_type,
            img.created_at,
          ],
        );
      }

      for (const s of valid.tables.app_settings) {
        await tx.run(
          `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)`,
          [s.key, s.value ?? null, s.updated_at],
        );
      }
    });
  } catch (error) {
    await Promise.all(written.map((uri) => fileStore.delete(uri)));
    throw error;
  }

  const kept = new Set(written);
  await Promise.all(oldUris.filter((uri) => !kept.has(uri)).map((uri) => fileStore.delete(uri)));
  return summarizeBackup(valid);
}

export async function shareBackup(password) {
  const payload = await buildBackupPayload();
  const encoded = await encodeBackup(payload, password);
  const filename = `GoldLedger-Backup-${todayISODate()}.goldledger`;
  const uri = await getFileStore().writeTextFile(filename, JSON.stringify(encoded));
  const Sharing = require('expo-sharing');
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/octet-stream',
      dialogTitle: 'Share GoldLedger backup',
    });
  }
  return { filename, uri, summary: summarizeBackup(payload), encrypted: Boolean(password) };
}

export { summarizeBackup };
