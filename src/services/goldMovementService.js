import { getDatabase } from '../database/connection';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso } from '../utils/dateUtils';
import {
  previewGoldGiven,
  previewGoldReturned,
  toBigInt,
  toSafeNumber,
} from '../utils/goldCalculations';
import { validateGoldGivenInput, validateGoldReturnedInput } from '../utils/validation';
import { assertActiveCustomer } from './customerService';
import { getGoldBalance, insertLedgerEntry } from './ledgerService';

const activeMovements = new Set();

export async function addGoldGiven(input) {
  const customerId = input?.customerId;
  if (!customerId) throw new AppError('VALIDATION', 'Customer is required.');
  if (activeMovements.has(customerId)) {
    throw new AppError('MOVEMENT_IN_PROGRESS', 'A gold transaction is already running for this customer.');
  }

  const data = validateGoldGivenInput(input);
  const db = getDatabase();
  activeMovements.add(customerId);
  try {
    return await db.withTransaction(async (tx) => {
      await assertActiveCustomer(customerId, tx);
      const previousScaled = toBigInt(await getGoldBalance(customerId, tx), 'Previous balance');
      if (
        input.expectedPreviousScaled !== undefined &&
        input.expectedPreviousScaled !== null &&
        toBigInt(input.expectedPreviousScaled) !== previousScaled
      ) {
        throw new AppError('BALANCE_CHANGED', 'The gold balance changed. Review and try again.');
      }

      const preview = previewGoldGiven({
        previousScaled,
        actualGramsScaled: data.actualGramsScaled,
        percentageBps: data.percentageBps,
      });

      const id = createId();
      const timestamp = nowIso();
      const mode = data.mode === 'MONEY_TO_GRAM' ? 'MONEY_TO_GRAM' : 'GRAM_ONLY';

      await tx.run(
        `INSERT INTO gold_movements (
          id, customer_id, movement_type, mode, actual_grams_scaled, percentage_bps,
          credited_grams_scaled, previous_balance_scaled, new_balance_scaled,
          transaction_date, notes, created_at, reversed_at
        ) VALUES (?, ?, 'GOLD_GIVEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          id,
          customerId,
          mode,
          toSafeNumber(preview.actualScaled, 'Actual gold grams'),
          toSafeNumber(preview.percentageBps, 'Agreed percentage'),
          toSafeNumber(preview.creditedScaled, 'Credited gold grams'),
          toSafeNumber(preview.previousScaled, 'Previous balance'),
          toSafeNumber(preview.newBalanceScaled, 'New balance'),
          data.transactionDate,
          data.notes,
          timestamp,
        ],
      );

      await insertLedgerEntry({
        customerId,
        transactionType: 'GOLD_GIVEN',
        referenceId: id,
        gramsDeltaScaled: preview.creditedScaled,
        balanceAfterScaled: preview.newBalanceScaled,
        transactionDate: data.transactionDate,
        tx,
      });

      return tx.get('SELECT * FROM gold_movements WHERE id = ?', [id]);
    });
  } finally {
    activeMovements.delete(customerId);
  }
}

export async function addGoldReturned(input) {
  const customerId = input?.customerId;
  if (!customerId) throw new AppError('VALIDATION', 'Customer is required.');
  if (activeMovements.has(customerId)) {
    throw new AppError('MOVEMENT_IN_PROGRESS', 'A gold transaction is already running for this customer.');
  }

  const data = validateGoldReturnedInput(input);
  const db = getDatabase();
  activeMovements.add(customerId);
  try {
    return await db.withTransaction(async (tx) => {
      await assertActiveCustomer(customerId, tx);
      const previousScaled = toBigInt(await getGoldBalance(customerId, tx), 'Previous balance');
      if (
        input.expectedPreviousScaled !== undefined &&
        input.expectedPreviousScaled !== null &&
        toBigInt(input.expectedPreviousScaled) !== previousScaled
      ) {
        throw new AppError('BALANCE_CHANGED', 'The gold balance changed. Review and try again.');
      }

      const preview = previewGoldReturned({
        previousScaled,
        returnedGramsScaled: data.returnedGramsScaled,
      });

      const id = createId();
      const timestamp = nowIso();

      await tx.run(
        `INSERT INTO gold_movements (
          id, customer_id, movement_type, mode, actual_grams_scaled, percentage_bps,
          credited_grams_scaled, previous_balance_scaled, new_balance_scaled,
          transaction_date, notes, created_at, reversed_at
        ) VALUES (?, ?, 'GOLD_RETURNED', 'GRAM_ONLY', NULL, NULL, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          id,
          customerId,
          toSafeNumber(preview.returnedScaled, 'Gold returned'),
          toSafeNumber(preview.previousScaled, 'Previous balance'),
          toSafeNumber(preview.newBalanceScaled, 'New balance'),
          data.transactionDate,
          data.notes,
          timestamp,
        ],
      );

      await insertLedgerEntry({
        customerId,
        transactionType: 'GOLD_RETURNED',
        referenceId: id,
        gramsDeltaScaled: -preview.returnedScaled,
        balanceAfterScaled: preview.newBalanceScaled,
        transactionDate: data.transactionDate,
        tx,
      });

      return tx.get('SELECT * FROM gold_movements WHERE id = ?', [id]);
    });
  } finally {
    activeMovements.delete(customerId);
  }
}

export async function reverseGoldMovement(movementId) {
  const db = getDatabase();
  return db.withTransaction(async (tx) => {
    const row = await tx.get('SELECT * FROM gold_movements WHERE id = ?', [movementId]);
    if (!row) throw new AppError('NOT_FOUND', 'Gold transaction not found.');
    if (row.reversed_at) {
      throw new AppError('ALREADY_REVERSED', 'This gold transaction has already been reversed.');
    }

    const current = BigInt(await getGoldBalance(row.customer_id, tx));
    const delta =
      row.movement_type === 'GOLD_GIVEN'
        ? -BigInt(row.credited_grams_scaled)
        : BigInt(row.credited_grams_scaled);
    const restored = current + delta;

    await tx.run('UPDATE gold_movements SET reversed_at = ? WHERE id = ?', [nowIso(), movementId]);

    await insertLedgerEntry({
      customerId: row.customer_id,
      transactionType: 'REVERSAL',
      referenceId: movementId,
      gramsDeltaScaled: delta,
      balanceAfterScaled: restored,
      transactionDate: row.transaction_date,
      tx,
    });

    return tx.get('SELECT * FROM gold_movements WHERE id = ?', [movementId]);
  });
}

export async function getGoldMovement(movementId, tx = null) {
  const db = tx || getDatabase();
  const row = await db.get('SELECT * FROM gold_movements WHERE id = ?', [movementId]);
  if (!row) throw new AppError('NOT_FOUND', 'Gold transaction not found.');
  return row;
}

export async function getCustomerGoldMovementTotals(customerId, tx = null) {
  const db = tx || getDatabase();
  const row = await db.get(
    `SELECT
      COALESCE(SUM(CASE WHEN movement_type = 'GOLD_GIVEN' AND reversed_at IS NULL THEN COALESCE(actual_grams_scaled, 0) ELSE 0 END), 0) AS actual_given_scaled,
      COALESCE(SUM(CASE WHEN movement_type = 'GOLD_GIVEN' AND reversed_at IS NULL THEN credited_grams_scaled ELSE 0 END), 0) AS credited_given_scaled,
      COALESCE(SUM(CASE WHEN movement_type = 'GOLD_RETURNED' AND reversed_at IS NULL THEN credited_grams_scaled ELSE 0 END), 0) AS returned_scaled,
      COALESCE(SUM(CASE WHEN movement_type = 'GOLD_GIVEN' AND reversed_at IS NULL THEN 1 ELSE 0 END), 0) AS given_count,
      COALESCE(SUM(CASE WHEN movement_type = 'GOLD_RETURNED' AND reversed_at IS NULL THEN 1 ELSE 0 END), 0) AS returned_count
     FROM gold_movements
     WHERE customer_id = ?`,
    [customerId],
  );
  return {
    actualGivenScaled: Number(row?.actual_given_scaled || 0),
    creditedGivenScaled: Number(row?.credited_given_scaled || 0),
    returnedScaled: Number(row?.returned_scaled || 0),
    givenCount: Number(row?.given_count || 0),
    returnedCount: Number(row?.returned_count || 0),
  };
}
