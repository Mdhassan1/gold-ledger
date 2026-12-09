import { getStore, persistStore } from '../database/webStore';
import { AppError } from '../utils/errors';
import { nowIso } from '../utils/dateUtils';
import { validatePin } from '../utils/validation';
import { bytesToBase64, base64ToBytes } from '../utils/base64';
import { createSalt, hashPin, PIN_ITERATIONS, safeEqual } from './backupCrypto';

export type ThemeMode = 'light' | 'dark' | 'system';

const THEME_MODES = new Set<ThemeMode>(['light', 'dark', 'system']);
const TIMEOUTS = new Set(['immediate', '60', '300', '900', 'session']);

export async function getSetting(key: string): Promise<string | null> {
  const db = getStore();
  const row = db.app_settings.find((s) => s.key === key);
  return row ? row.value : null;
}

export async function setSetting(key: string, value: string | null): Promise<void> {
  const db = getStore();
  const existing = db.app_settings.find((s) => s.key === key);
  const serialized = value === null || value === undefined ? null : String(value);
  const updatedAt = nowIso();
  if (existing) {
    existing.value = serialized;
    existing.updated_at = updatedAt;
  } else {
    db.app_settings.push({ key, value: serialized, updated_at: updatedAt });
  }
  persistStore(db);
}

export async function getThemeMode(): Promise<ThemeMode> {
  const value = (await getSetting('theme')) as ThemeMode | null;
  return value && THEME_MODES.has(value) ? value : 'light';
}

export async function setThemeMode(mode: ThemeMode): Promise<ThemeMode> {
  if (!THEME_MODES.has(mode)) {
    throw new AppError('VALIDATION', 'Choose light, dark, or system default.');
  }
  await setSetting('theme', mode);
  return mode;
}

export async function getBusinessProfile() {
  return {
    name: (await getSetting('business_name')) || '',
    phone: (await getSetting('business_phone')) || '',
    address: (await getSetting('business_address')) || '',
    currency: (await getSetting('currency')) || 'INR',
    gramPrecision: 4,
  };
}

export async function saveBusinessProfile({ name, phone, address }: { name?: string; phone?: string; address?: string }) {
  const clean = (value: string | undefined, max: number) => String(value ?? '').trim().slice(0, max);
  await setSetting('business_name', clean(name, 80));
  await setSetting('business_phone', clean(phone, 20));
  await setSetting('business_address', clean(address, 300));
  await setSetting('currency', 'INR');
  await setSetting('gram_precision', '4');
  return getBusinessProfile();
}

export async function getSecurityState() {
  const hash = await getSetting('pin_hash');
  const timeout = await getSetting('lock_timeout');
  return {
    hasPin: Boolean(hash),
    timeout: timeout && TIMEOUTS.has(timeout) ? timeout : 'immediate',
    biometricEnabled: (await getSetting('biometric_enabled')) === '1',
  };
}

export async function setPin(pin: string, { iterations = PIN_ITERATIONS } = {}) {
  const normalized = validatePin(pin);
  const salt = createSalt(16);
  const hash = await hashPin(normalized, salt, iterations);
  await setSetting('pin_hash', hash);
  await setSetting('pin_salt', bytesToBase64(salt));
  await setSetting('pin_iterations', String(iterations));
  if (!(await getSetting('lock_timeout'))) {
    await setSetting('lock_timeout', 'immediate');
  }
}

export async function verifyPin(pin: string): Promise<boolean> {
  const hash = await getSetting('pin_hash');
  const salt = await getSetting('pin_salt');
  if (!hash || !salt) return false;
  const iterations = Number(await getSetting('pin_iterations')) || PIN_ITERATIONS;
  const candidate = await hashPin(String(pin ?? ''), base64ToBytes(salt), iterations);
  return safeEqual(candidate, hash);
}

export async function clearPin(pin: string) {
  const valid = await verifyPin(pin);
  if (!valid) throw new AppError('INVALID_PIN', 'The current PIN is incorrect.');
  const db = getStore();
  const keys = new Set(['pin_hash', 'pin_salt', 'pin_iterations', 'biometric_enabled']);
  db.app_settings = db.app_settings.filter((s) => !keys.has(s.key));
  persistStore(db);
}

export async function changePin(currentPin: string, nextPin: string, options?: { iterations?: number }) {
  const valid = await verifyPin(currentPin);
  if (!valid) throw new AppError('INVALID_PIN', 'The current PIN is incorrect.');
  await setPin(nextPin, options);
}

export async function setLockTimeout(timeout: string) {
  if (!TIMEOUTS.has(timeout)) throw new AppError('VALIDATION', 'Choose a lock timeout.');
  await setSetting('lock_timeout', timeout);
}

export async function getDatabaseInfo() {
  const db = getStore();
  return {
    schemaVersion: 1,
    path: 'Browser localStorage',
    counts: {
      customers: db.customers.length,
      income_transactions: db.income_transactions.length,
      advance_transactions: db.advance_transactions.length,
      gold_conversions: db.gold_conversions.length,
      gold_ledger: db.gold_ledger.length,
      gold_movements: db.gold_movements.length,
      customer_images: db.customer_images.length,
      app_settings: db.app_settings.length,
    },
  };
}
