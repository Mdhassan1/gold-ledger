import { getDatabase } from '../database/connection';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso } from '../utils/dateUtils';
import { toSafeNumber } from '../utils/goldCalculations';
import { validateAdvanceInput } from '../utils/validation';
import { assertActiveCustomer } from './customerService';

export async function getAdvanceSummary(customerId, tx = null) {
  const db = tx || getDatabase();
  const row = await db.get(
    `SELECT
      COALESCE(SUM(CASE WHEN transaction_type = 'DEPOSIT' THEN amount_paise ELSE 0 END), 0) AS deposited_paise,
      COALESCE(SUM(CASE WHEN transaction_type = 'CONSUMPTION' THEN amount_paise ELSE 0 END), 0) AS consumed_paise,
      COALESCE(SUM(CASE WHEN transaction_type = 'REVERSAL' THEN amount_paise ELSE 0 END), 0) AS reversed_paise
     FROM advance_transactions
     WHERE customer_id = ?`,
    [customerId],
  );
  const depositedPaise = Number(row?.deposited_paise || 0);
  const consumedPaise = Number(row?.consumed_paise || 0);
  const reversedPaise = Number(row?.reversed_paise || 0);
  return {
    availablePaise: depositedPaise + reversedPaise - consumedPaise,
    depositedPaise,
    consumedPaise,
    reversedPaise,
  };
}

export async function addAdvance(input) {
  const data = validateAdvanceInput(input);
  const db = getDatabase();
  return db.withTransaction(async (tx) => {
    await assertActiveCustomer(input.customerId, tx);
    const id = createId();
    const amountPaise = toSafeNumber(data.amountPaise, 'Advance amount');
    await tx.run(
      `INSERT INTO advance_transactions (
        id, customer_id, transaction_type, amount_paise, transaction_date, conversion_id, payment_method, notes, created_at
      ) VALUES (?, ?, 'DEPOSIT', ?, ?, NULL, ?, ?, ?)`,
      [id, input.customerId, amountPaise, data.transactionDate, data.paymentMethod, data.notes, nowIso()],
    );
    const record = await tx.get('SELECT * FROM advance_transactions WHERE id = ?', [id]);
    const summary = await getAdvanceSummary(input.customerId, tx);
    return { record, summary };
  });
}

export async function listAdvances(customerId, tx = null) {
  const db = tx || getDatabase();
  return db.all(
    `SELECT * FROM advance_transactions
     WHERE customer_id = ?
     ORDER BY transaction_date DESC, created_at DESC, rowid DESC`,
    [customerId],
  );
}

export async function getAdvance(advanceId, tx = null) {
  const db = tx || getDatabase();
  const row = await db.get('SELECT * FROM advance_transactions WHERE id = ?', [advanceId]);
  if (!row) {
    throw new AppError('NOT_FOUND', 'Advance record not found.');
  }
  return row;
}
