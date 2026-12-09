export interface CustomerRow {
  id: string;
  name: string;
  phone: string | null;
  normalized_phone: string | null;
  address: string | null;
  notes: string | null;
  opening_gold_grams: number;
  created_at: string;
  updated_at: string;
  is_archived: number;
}

export interface IncomeRow {
  id: string;
  customer_id: string;
  amount_paise: number;
  payment_date: string;
  payment_method: string;
  notes: string | null;
  conversion_status: 'UNCONVERTED' | 'CONVERTED';
  conversion_id: string | null;
  created_at: string;
}

export interface AdvanceRow {
  id: string;
  customer_id: string;
  transaction_type: 'DEPOSIT' | 'CONSUMPTION' | 'REVERSAL';
  amount_paise: number;
  transaction_date: string;
  conversion_id: string | null;
  payment_method: string | null;
  notes: string | null;
  created_at: string;
}

export interface ConversionRow {
  id: string;
  customer_id: string;
  previous_balance_scaled: number;
  income_amount_paise: number;
  advance_amount_paise: number;
  total_amount_paise: number;
  gold_rate_paise_per_gram: number;
  converted_grams_scaled: number;
  new_balance_scaled: number;
  conversion_date: string;
  notes: string | null;
  created_at: string;
  reversed_at: string | null;
}

export interface LedgerRow {
  id: string;
  customer_id: string;
  transaction_type: 'OPENING' | 'CONVERSION' | 'REVERSAL' | 'GOLD_GIVEN' | 'GOLD_RETURNED';
  reference_id: string | null;
  grams_delta_scaled: number;
  balance_after_scaled: number;
  transaction_date: string;
  created_at: string;
}

export interface GoldMovementRow {
  id: string;
  customer_id: string;
  movement_type: 'GOLD_GIVEN' | 'GOLD_RETURNED';
  mode: 'GRAM_ONLY' | 'MONEY_TO_GRAM';
  actual_grams_scaled: number | null;
  percentage_bps: number | null;
  credited_grams_scaled: number;
  previous_balance_scaled: number;
  new_balance_scaled: number;
  transaction_date: string;
  notes: string | null;
  created_at: string;
  reversed_at: string | null;
}

export interface CustomerImageRow {
  id: string;
  customer_id: string;
  image_name: string;
  image_date: string;
  local_uri: string;
  mime_type: string | null;
  created_at: string;
}

export interface AppSettingRow {
  key: string;
  value: string | null;
  updated_at: string;
}

export interface GoldLedgerDbState {
  customers: CustomerRow[];
  income_transactions: IncomeRow[];
  advance_transactions: AdvanceRow[];
  gold_conversions: ConversionRow[];
  gold_ledger: LedgerRow[];
  gold_movements: GoldMovementRow[];
  customer_images: CustomerImageRow[];
  app_settings: AppSettingRow[];
}

const STORAGE_KEY = 'goldledger_db_v1';

function emptyState(): GoldLedgerDbState {
  return {
    customers: [],
    income_transactions: [],
    advance_transactions: [],
    gold_conversions: [],
    gold_ledger: [],
    gold_movements: [],
    customer_images: [],
    app_settings: [],
  };
}

let memoryState: GoldLedgerDbState | null = null;
let initialized = false;

function cloneState(state: GoldLedgerDbState): GoldLedgerDbState {
  return JSON.parse(JSON.stringify(state)) as GoldLedgerDbState;
}

function loadFromStorage(): GoldLedgerDbState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<GoldLedgerDbState>;
    return {
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      income_transactions: Array.isArray(parsed.income_transactions) ? parsed.income_transactions : [],
      advance_transactions: Array.isArray(parsed.advance_transactions) ? parsed.advance_transactions : [],
      gold_conversions: Array.isArray(parsed.gold_conversions) ? parsed.gold_conversions : [],
      gold_ledger: Array.isArray(parsed.gold_ledger) ? parsed.gold_ledger : [],
      gold_movements: Array.isArray(parsed.gold_movements) ? parsed.gold_movements : [],
      customer_images: Array.isArray(parsed.customer_images) ? parsed.customer_images : [],
      app_settings: Array.isArray(parsed.app_settings) ? parsed.app_settings : [],
    };
  } catch {
    return emptyState();
  }
}

function saveToStorage(state: GoldLedgerDbState): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Keep operating from memory if storage quota is temporarily unavailable.
  }
}

export function initWebStore(): GoldLedgerDbState {
  if (!initialized || !memoryState) {
    memoryState = loadFromStorage();
    initialized = true;
  }
  return memoryState;
}

export function getStore(tx?: GoldLedgerDbState): GoldLedgerDbState {
  if (tx) return tx;
  return initWebStore();
}

export function persistStore(state?: GoldLedgerDbState): void {
  const target = state || initWebStore();
  memoryState = target;
  saveToStorage(target);
}

let txLock: Promise<unknown> = Promise.resolve();

export function withTransaction<T>(fn: (tx: GoldLedgerDbState) => Promise<T> | T): Promise<T> {
  const run = txLock.then(async () => {
    const current = initWebStore();
    const draft = cloneState(current);
    const result = await fn(draft);
    memoryState = draft;
    saveToStorage(draft);
    return result;
  });
  txLock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function clearWebStore(): void {
  memoryState = emptyState();
  initialized = true;
  saveToStorage(memoryState);
}
