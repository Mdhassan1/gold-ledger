import { getStore, GoldLedgerDbState } from '../database/webStore';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso } from '../utils/dateUtils';
import { toSafeNumber } from '../utils/goldCalculations';

export interface TimelineItem {
  id: string;
  kind: 'INCOME' | 'ADVANCE' | 'CONVERSION' | 'GOLD_GIVEN' | 'GOLD_RETURNED';
  transaction_date: string;
  amount_paise: number;
  grams_scaled: number | null;
  actual_grams_scaled?: number | null;
  percentage_bps?: number | null;
  rate_paise_per_gram?: number | null;
  balance_after_scaled?: number | null;
  mode?: 'GRAM_ONLY' | 'MONEY_TO_GRAM' | null;
  status: string;
  payment_method: string | null;
  notes: string | null;
  created_at: string;
  conversion_id: string | null;
  customer_name?: string | null;
}

export async function getGoldBalance(customerId: string, tx?: GoldLedgerDbState): Promise<number> {
  const db = getStore(tx);
  const entries = db.gold_ledger
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry }) => entry.customer_id === customerId)
    .sort((a, b) => {
      if (a.entry.created_at !== b.entry.created_at) {
        return b.entry.created_at.localeCompare(a.entry.created_at);
      }
      return b.idx - a.idx;
    });

  if (!entries.length) {
    const customer = db.customers.find((c) => c.id === customerId);
    if (!customer) throw new AppError('NOT_FOUND', 'Customer not found.');
    return Number(customer.opening_gold_grams);
  }
  return Number(entries[0].entry.balance_after_scaled);
}

export async function insertLedgerEntry({
  customerId,
  transactionType,
  referenceId,
  gramsDeltaScaled,
  balanceAfterScaled,
  transactionDate,
  tx,
}: {
  customerId: string;
  transactionType: 'OPENING' | 'CONVERSION' | 'REVERSAL' | 'GOLD_GIVEN' | 'GOLD_RETURNED';
  referenceId?: string | null;
  gramsDeltaScaled: bigint | number;
  balanceAfterScaled: bigint | number;
  transactionDate: string;
  tx?: GoldLedgerDbState;
}): Promise<string> {
  const db = getStore(tx);
  const id = createId();
  db.gold_ledger.push({
    id,
    customer_id: customerId,
    transaction_type: transactionType,
    reference_id: referenceId || null,
    grams_delta_scaled: toSafeNumber(gramsDeltaScaled, 'Gold movement'),
    balance_after_scaled: toSafeNumber(balanceAfterScaled, 'Gold balance'),
    transaction_date: transactionDate,
    created_at: nowIso(),
  });
  return id;
}

export async function getTimeline(customerId: string, tx?: GoldLedgerDbState): Promise<TimelineItem[]> {
  const db = getStore(tx);
  const items: TimelineItem[] = [
    ...db.gold_movements
      .filter((row) => row.customer_id === customerId)
      .map((row) => ({
        id: row.id,
        kind: row.movement_type,
        transaction_date: row.transaction_date,
        amount_paise: 0,
        grams_scaled: row.credited_grams_scaled,
        actual_grams_scaled: row.actual_grams_scaled,
        percentage_bps: row.percentage_bps,
        balance_after_scaled: row.new_balance_scaled,
        mode: row.mode,
        status: row.reversed_at ? 'REVERSED' : 'COMPLETED',
        payment_method: null,
        notes: row.notes,
        created_at: row.created_at,
        conversion_id: null,
      })),
    ...db.income_transactions
      .filter((row) => row.customer_id === customerId)
      .map((row) => ({
        id: row.id,
        kind: 'INCOME' as const,
        transaction_date: row.payment_date,
        amount_paise: row.amount_paise,
        grams_scaled: null,
        status: row.conversion_status,
        payment_method: row.payment_method,
        notes: row.notes,
        created_at: row.created_at,
        conversion_id: row.conversion_id,
      })),
    ...db.advance_transactions
      .filter((row) => row.customer_id === customerId)
      .map((row) => ({
        id: row.id,
        kind: 'ADVANCE' as const,
        transaction_date: row.transaction_date,
        amount_paise: row.amount_paise,
        grams_scaled: null,
        status: row.transaction_type,
        payment_method: row.payment_method,
        notes: row.notes,
        created_at: row.created_at,
        conversion_id: row.conversion_id,
      })),
    ...db.gold_conversions
      .filter((row) => row.customer_id === customerId)
      .map((row) => ({
        id: row.id,
        kind: 'CONVERSION' as const,
        transaction_date: row.conversion_date,
        amount_paise: row.total_amount_paise,
        grams_scaled: row.converted_grams_scaled,
        rate_paise_per_gram: row.gold_rate_paise_per_gram,
        balance_after_scaled: row.new_balance_scaled,
        status: row.reversed_at ? 'REVERSED' : 'COMPLETED',
        payment_method: null,
        notes: row.notes,
        created_at: row.created_at,
        conversion_id: null,
      })),
  ];

  return items.sort((a, b) => {
    if (a.transaction_date !== b.transaction_date) {
      return b.transaction_date.localeCompare(a.transaction_date);
    }
    return b.created_at.localeCompare(a.created_at);
  });
}

export async function reconstructBalance(customerId: string, tx?: GoldLedgerDbState) {
  const db = getStore(tx);
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) throw new AppError('NOT_FOUND', 'Customer not found.');
  const entries = db.gold_ledger.filter((e) => e.customer_id === customerId);
  const deltaSum = entries.reduce((sum, e) => sum + Number(e.grams_delta_scaled), 0);
  const latest = await getGoldBalance(customerId, db);
  const opening = Number(customer.opening_gold_grams);
  return {
    opening,
    fromDeltas: deltaSum,
    latest,
    consistent: deltaSum === latest,
    entries: entries.length,
  };
}
