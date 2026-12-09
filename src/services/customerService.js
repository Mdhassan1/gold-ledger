import { getDatabase } from '../database/connection';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso, todayISODate } from '../utils/dateUtils';
import { toSafeNumber } from '../utils/goldCalculations';
import { likeContains, validateCustomerInput } from '../utils/validation';

const CUSTOMER_SUMMARY_SQL = `
SELECT
  c.*,
  COALESCE(
    (
      SELECT gl.balance_after_scaled
      FROM gold_ledger gl
      WHERE gl.customer_id = c.id
      ORDER BY gl.created_at DESC, gl.rowid DESC
      LIMIT 1
    ),
    c.opening_gold_grams
  ) AS gold_balance_scaled,
  COALESCE(
    (
      SELECT SUM(
        CASE
          WHEN a.transaction_type IN ('DEPOSIT', 'REVERSAL') THEN a.amount_paise
          WHEN a.transaction_type = 'CONSUMPTION' THEN -a.amount_paise
          ELSE 0
        END
      )
      FROM advance_transactions a
      WHERE a.customer_id = c.id
    ),
    0
  ) AS advance_balance_paise,
  (
    SELECT MAX(d)
    FROM (
      SELECT payment_date AS d FROM income_transactions WHERE customer_id = c.id
      UNION ALL
      SELECT transaction_date AS d FROM advance_transactions WHERE customer_id = c.id AND transaction_type = 'DEPOSIT'
    )
  ) AS last_payment_date
FROM customers c
`;

async function findPhoneDuplicate(db, normalizedPhone, excludeId = null) {
  if (!normalizedPhone) return null;
  return db.get(
    `SELECT id, name FROM customers
     WHERE normalized_phone = ? AND is_archived = 0 AND id != ?
     LIMIT 1`,
    [normalizedPhone, excludeId || ''],
  );
}

export async function getCustomer(customerId, tx = null) {
  const db = tx || getDatabase();
  const row = await db.get(`${CUSTOMER_SUMMARY_SQL} WHERE c.id = ?`, [customerId]);
  if (!row) {
    throw new AppError('NOT_FOUND', 'Customer not found.');
  }
  return row;
}

export async function assertActiveCustomer(customerId, tx = null) {
  const customer = await getCustomer(customerId, tx);
  if (customer.is_archived) {
    throw new AppError('ARCHIVED', 'This customer is archived. Restore the customer before adding transactions.');
  }
  return customer;
}

export async function listCustomers(query = '', { includeArchived = false } = {}, tx = null) {
  const db = tx || getDatabase();
  const trimmed = String(query || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  const conditions = [];
  const params = [];

  if (!includeArchived) {
    conditions.push('c.is_archived = 0');
  }

  if (trimmed) {
    const namePattern = likeContains(trimmed.toLowerCase());
    if (digits) {
      const digitPattern = likeContains(digits);
      conditions.push(
        `(LOWER(c.name) LIKE ? ESCAPE '\\' OR COALESCE(LOWER(c.phone), '') LIKE ? ESCAPE '\\' OR COALESCE(c.normalized_phone, '') LIKE ? ESCAPE '\\')`,
      );
      params.push(namePattern, namePattern, digitPattern);
    } else {
      conditions.push(`(LOWER(c.name) LIKE ? ESCAPE '\\' OR COALESCE(LOWER(c.phone), '') LIKE ? ESCAPE '\\')`);
      params.push(namePattern, namePattern);
    }
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db.all(
    `${CUSTOMER_SUMMARY_SQL} ${where} ORDER BY c.is_archived ASC, LOWER(c.name) ASC, c.id ASC`,
    params,
  );
}

export async function createCustomer(input) {
  const data = validateCustomerInput(input, { requireFinancial: true });
  const db = getDatabase();
  return db.withTransaction(async (tx) => {
    const duplicate = await findPhoneDuplicate(tx, data.normalizedPhone, null);
    if (duplicate && !input.confirmDuplicate) {
      throw new AppError(
        'DUPLICATE_PHONE',
        `${duplicate.name} already uses this mobile number. Save this customer anyway?`,
        { existingName: duplicate.name },
      );
    }

    const id = createId();
    const timestamp = nowIso();
    const opening = toSafeNumber(data.openingGoldScaled, 'Opening gold balance');
    const advance = toSafeNumber(data.openingAdvancePaise, 'Opening advance');

    await tx.run(
      `INSERT INTO customers (
        id, name, phone, normalized_phone, address, notes, opening_gold_grams, created_at, updated_at, is_archived
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [id, data.name, data.phone, data.normalizedPhone, data.address, data.notes, opening, timestamp, timestamp],
    );

    await tx.run(
      `INSERT INTO gold_ledger (
        id, customer_id, transaction_type, reference_id, grams_delta_scaled, balance_after_scaled, transaction_date, created_at
      ) VALUES (?, ?, 'OPENING', ?, ?, ?, ?, ?)`,
      [createId(), id, id, opening, opening, todayISODate(), timestamp],
    );

    if (advance > 0) {
      await tx.run(
        `INSERT INTO advance_transactions (
          id, customer_id, transaction_type, amount_paise, transaction_date, conversion_id, payment_method, notes, created_at
        ) VALUES (?, ?, 'DEPOSIT', ?, ?, NULL, 'CASH', 'Opening advance', ?)`,
        [createId(), id, advance, todayISODate(), timestamp],
      );
    }

    return getCustomer(id, tx);
  });
}

export async function updateCustomer(input) {
  const data = validateCustomerInput(input);
  const db = getDatabase();
  return db.withTransaction(async (tx) => {
    const existing = await tx.get('SELECT id FROM customers WHERE id = ?', [input.id]);
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Customer not found.');
    }
    const duplicate = await findPhoneDuplicate(tx, data.normalizedPhone, input.id);
    if (duplicate && !input.confirmDuplicate) {
      throw new AppError(
        'DUPLICATE_PHONE',
        `${duplicate.name} already uses this mobile number. Save this change anyway?`,
        { existingName: duplicate.name },
      );
    }
    await tx.run(
      `UPDATE customers
       SET name = ?, phone = ?, normalized_phone = ?, address = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [data.name, data.phone, data.normalizedPhone, data.address, data.notes, nowIso(), input.id],
    );
    return getCustomer(input.id, tx);
  });
}

export async function setCustomerArchived(customerId, archived) {
  const db = getDatabase();
  const existing = await db.get('SELECT id FROM customers WHERE id = ?', [customerId]);
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Customer not found.');
  }
  await db.run('UPDATE customers SET is_archived = ?, updated_at = ? WHERE id = ?', [
    archived ? 1 : 0,
    nowIso(),
    customerId,
  ]);
  return getCustomer(customerId);
}
