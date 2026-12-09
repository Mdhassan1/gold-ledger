import { getDatabase } from '../database/connection';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso } from '../utils/dateUtils';
import { toSafeNumber } from '../utils/goldCalculations';

export async function getGoldBalance(customerId, tx = null) {
  const db = tx || getDatabase();
  const latest = await db.get(
    `SELECT balance_after_scaled
     FROM gold_ledger
     WHERE customer_id = ?
     ORDER BY created_at DESC, rowid DESC
     LIMIT 1`,
    [customerId],
  );
  if (latest) {
    return Number(latest.balance_after_scaled);
  }
  const customer = await db.get('SELECT opening_gold_grams FROM customers WHERE id = ?', [customerId]);
  if (!customer) {
    throw new AppError('NOT_FOUND', 'Customer not found.');
  }
  return Number(customer.opening_gold_grams);
}

export async function insertLedgerEntry({
  customerId,
  transactionType,
  referenceId = null,
  gramsDeltaScaled,
  balanceAfterScaled,
  transactionDate,
  tx = null,
}) {
  const db = tx || getDatabase();
  const id = createId();
  await db.run(
    `INSERT INTO gold_ledger (
      id, customer_id, transaction_type, reference_id, grams_delta_scaled, balance_after_scaled, transaction_date, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      customerId,
      transactionType,
      referenceId || null,
      toSafeNumber(gramsDeltaScaled, 'Gold movement'),
      toSafeNumber(balanceAfterScaled, 'Gold balance'),
      transactionDate,
      nowIso(),
    ],
  );
  return id;
}

export async function getTimeline(customerId, tx = null) {
  const db = tx || getDatabase();
  const [movements, income, advances, conversions] = await Promise.all([
    db.all('SELECT * FROM gold_movements WHERE customer_id = ?', [customerId]),
    db.all('SELECT * FROM income_transactions WHERE customer_id = ?', [customerId]),
    db.all('SELECT * FROM advance_transactions WHERE customer_id = ?', [customerId]),
    db.all('SELECT * FROM gold_conversions WHERE customer_id = ?', [customerId]),
  ]);

  const items = [
    ...movements.map((row) => ({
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
    ...income.map((row) => ({
      id: row.id,
      kind: 'INCOME',
      transaction_date: row.payment_date,
      amount_paise: row.amount_paise,
      grams_scaled: null,
      status: row.conversion_status,
      payment_method: row.payment_method,
      notes: row.notes,
      created_at: row.created_at,
      conversion_id: row.conversion_id,
    })),
    ...advances.map((row) => ({
      id: row.id,
      kind: 'ADVANCE',
      transaction_date: row.transaction_date,
      amount_paise: row.amount_paise,
      grams_scaled: null,
      status: row.transaction_type,
      payment_method: row.payment_method,
      notes: row.notes,
      created_at: row.created_at,
      conversion_id: row.conversion_id,
    })),
    ...conversions.map((row) => ({
      id: row.id,
      kind: 'CONVERSION',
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

export async function reconstructBalance(customerId, tx = null) {
  const db = tx || getDatabase();
  const customer = await db.get('SELECT opening_gold_grams FROM customers WHERE id = ?', [customerId]);
  if (!customer) {
    throw new AppError('NOT_FOUND', 'Customer not found.');
  }
  const agg = await db.get(
    `SELECT COALESCE(SUM(grams_delta_scaled), 0) AS delta_sum, COUNT(*) AS entries
     FROM gold_ledger
     WHERE customer_id = ?`,
    [customerId],
  );
  const deltaSum = Number(agg?.delta_sum || 0);
  const latest = await getGoldBalance(customerId, db);
  return {
    opening: Number(customer.opening_gold_grams),
    fromDeltas: deltaSum,
    latest,
    consistent: deltaSum === latest,
    entries: Number(agg?.entries || 0),
  };
}
