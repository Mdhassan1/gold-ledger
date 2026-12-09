import { getDatabase } from '../database/connection';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso } from '../utils/dateUtils';
import { toSafeNumber } from '../utils/goldCalculations';
import { validateIncomeInput } from '../utils/validation';
import { assertActiveCustomer } from './customerService';

export async function addIncome(input) {
  const data = validateIncomeInput(input);
  const db = getDatabase();
  return db.withTransaction(async (tx) => {
    await assertActiveCustomer(input.customerId, tx);
    const id = createId();
    const createdAt = nowIso();
    const amountPaise = toSafeNumber(data.amountPaise, 'Income amount');
    await tx.run(
      `INSERT INTO income_transactions (
        id, customer_id, amount_paise, payment_date, payment_method, notes, conversion_status, conversion_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'UNCONVERTED', NULL, ?)`,
      [id, input.customerId, amountPaise, data.paymentDate, data.paymentMethod, data.notes, createdAt],
    );
    return tx.get('SELECT * FROM income_transactions WHERE id = ?', [id]);
  });
}

export async function listIncome(customerId, options = {}, tx = null) {
  const db = tx || getDatabase();
  const conditions = ['customer_id = ?'];
  const params = [customerId];
  if (options.status && options.status !== 'ALL') {
    conditions.push('conversion_status = ?');
    params.push(options.status);
  }
  if (options.paymentDate) {
    conditions.push('payment_date = ?');
    params.push(options.paymentDate);
  }
  return db.all(
    `SELECT * FROM income_transactions
     WHERE ${conditions.join(' AND ')}
     ORDER BY payment_date DESC, created_at DESC, rowid DESC`,
    params,
  );
}

export async function listUnconvertedIncome(customerId, tx = null) {
  const db = tx || getDatabase();
  return db.all(
    `SELECT * FROM income_transactions
     WHERE customer_id = ? AND conversion_status = 'UNCONVERTED'
     ORDER BY payment_date ASC, created_at ASC, rowid ASC`,
    [customerId],
  );
}

export async function getIncomeSummary(customerId, tx = null) {
  const db = tx || getDatabase();
  const row = await db.get(
    `SELECT
      COALESCE(SUM(amount_paise), 0) AS total_paise,
      COALESCE(SUM(CASE WHEN conversion_status = 'CONVERTED' THEN amount_paise ELSE 0 END), 0) AS converted_paise,
      COALESCE(SUM(CASE WHEN conversion_status = 'UNCONVERTED' THEN amount_paise ELSE 0 END), 0) AS unconverted_paise,
      COUNT(*) AS payment_count,
      COALESCE(SUM(CASE WHEN conversion_status = 'UNCONVERTED' THEN 1 ELSE 0 END), 0) AS unconverted_count
     FROM income_transactions
     WHERE customer_id = ?`,
    [customerId],
  );
  const totalPaise = Number(row?.total_paise || 0);
  const convertedPaise = Number(row?.converted_paise || 0);
  const unconvertedPaise = Number(row?.unconverted_paise || 0);
  return {
    totalPaise,
    unconvertedPaise,
    convertedPaise,
    paymentCount: Number(row?.payment_count || 0),
    unconvertedCount: Number(row?.unconverted_count || 0),
    reconciles: totalPaise === convertedPaise + unconvertedPaise,
  };
}

async function requireUnconverted(tx, incomeId, customerId) {
  const row = await tx.get(
    'SELECT * FROM income_transactions WHERE id = ? AND customer_id = ?',
    [incomeId, customerId],
  );
  if (!row) {
    throw new AppError('NOT_FOUND', 'Income record not found.');
  }
  if (row.conversion_status !== 'UNCONVERTED' || row.conversion_id) {
    throw new AppError(
      'ALREADY_CONVERTED',
      'Converted income cannot be changed. Reverse the gold conversion instead.',
    );
  }
  return row;
}

export async function updateUnconvertedIncome(input) {
  const data = validateIncomeInput(input);
  const db = getDatabase();
  return db.withTransaction(async (tx) => {
    await assertActiveCustomer(input.customerId, tx);
    await requireUnconverted(tx, input.incomeId, input.customerId);
    const amountPaise = toSafeNumber(data.amountPaise, 'Income amount');
    await tx.run(
      `UPDATE income_transactions
       SET amount_paise = ?, payment_date = ?, payment_method = ?, notes = ?
       WHERE id = ? AND customer_id = ?`,
      [amountPaise, data.paymentDate, data.paymentMethod, data.notes, input.incomeId, input.customerId],
    );
    return tx.get('SELECT * FROM income_transactions WHERE id = ?', [input.incomeId]);
  });
}

export async function deleteUnconvertedIncome(incomeId, customerId) {
  const db = getDatabase();
  return db.withTransaction(async (tx) => {
    await requireUnconverted(tx, incomeId, customerId);
    await tx.run(
      `DELETE FROM income_transactions
       WHERE id = ? AND customer_id = ? AND conversion_status = 'UNCONVERTED'`,
      [incomeId, customerId],
    );
    return getIncomeSummary(customerId, tx);
  });
}

export async function getIncome(incomeId, tx = null) {
  const db = tx || getDatabase();
  const row = await db.get('SELECT * FROM income_transactions WHERE id = ?', [incomeId]);
  if (!row) {
    throw new AppError('NOT_FOUND', 'Income record not found.');
  }
  return row;
}
