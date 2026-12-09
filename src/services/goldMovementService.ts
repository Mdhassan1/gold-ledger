import { getStore, GoldLedgerDbState, GoldMovementRow, withTransaction } from '../database/webStore';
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

const activeMovements = new Set<string>();

export interface GoldMovementTotals {
  actualGivenScaled: number;
  creditedGivenScaled: number;
  returnedScaled: number;
  givenCount: number;
  returnedCount: number;
}

export async function addGoldGiven(input: {
  customerId: string;
  mode: 'GRAM_ONLY' | 'MONEY_TO_GRAM';
  actualGrams: string;
  percentage: string;
  transactionDate: string;
  notes?: string;
  expectedPreviousScaled?: number | null;
}): Promise<GoldMovementRow> {
  const customerId = input?.customerId;
  if (!customerId) throw new AppError('VALIDATION', 'Customer is required.');
  if (activeMovements.has(customerId)) {
    throw new AppError('MOVEMENT_IN_PROGRESS', 'A gold transaction is already running for this customer.');
  }

  const data = validateGoldGivenInput(input);
  activeMovements.add(customerId);
  try {
    return await withTransaction(async (tx) => {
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
      const row: GoldMovementRow = {
        id,
        customer_id: customerId,
        movement_type: 'GOLD_GIVEN',
        mode: data.mode === 'MONEY_TO_GRAM' ? 'MONEY_TO_GRAM' : 'GRAM_ONLY',
        actual_grams_scaled: toSafeNumber(preview.actualScaled, 'Actual gold grams'),
        percentage_bps: toSafeNumber(preview.percentageBps, 'Agreed percentage'),
        credited_grams_scaled: toSafeNumber(preview.creditedScaled, 'Credited gold grams'),
        previous_balance_scaled: toSafeNumber(preview.previousScaled, 'Previous balance'),
        new_balance_scaled: toSafeNumber(preview.newBalanceScaled, 'New balance'),
        transaction_date: data.transactionDate,
        notes: data.notes,
        created_at: timestamp,
        reversed_at: null,
      };
      tx.gold_movements.push(row);

      await insertLedgerEntry({
        customerId,
        transactionType: 'GOLD_GIVEN',
        referenceId: id,
        gramsDeltaScaled: preview.creditedScaled,
        balanceAfterScaled: preview.newBalanceScaled,
        transactionDate: data.transactionDate,
        tx,
      });

      return row;
    });
  } finally {
    activeMovements.delete(customerId);
  }
}

export async function addGoldReturned(input: {
  customerId: string;
  returnedGrams: string;
  transactionDate: string;
  notes?: string;
  expectedPreviousScaled?: number | null;
}): Promise<GoldMovementRow> {
  const customerId = input?.customerId;
  if (!customerId) throw new AppError('VALIDATION', 'Customer is required.');
  if (activeMovements.has(customerId)) {
    throw new AppError('MOVEMENT_IN_PROGRESS', 'A gold transaction is already running for this customer.');
  }

  const data = validateGoldReturnedInput(input);
  activeMovements.add(customerId);
  try {
    return await withTransaction(async (tx) => {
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
      const row: GoldMovementRow = {
        id,
        customer_id: customerId,
        movement_type: 'GOLD_RETURNED',
        mode: 'GRAM_ONLY',
        actual_grams_scaled: null,
        percentage_bps: null,
        credited_grams_scaled: toSafeNumber(preview.returnedScaled, 'Gold returned'),
        previous_balance_scaled: toSafeNumber(preview.previousScaled, 'Previous balance'),
        new_balance_scaled: toSafeNumber(preview.newBalanceScaled, 'New balance'),
        transaction_date: data.transactionDate,
        notes: data.notes,
        created_at: timestamp,
        reversed_at: null,
      };
      tx.gold_movements.push(row);

      await insertLedgerEntry({
        customerId,
        transactionType: 'GOLD_RETURNED',
        referenceId: id,
        gramsDeltaScaled: -preview.returnedScaled,
        balanceAfterScaled: preview.newBalanceScaled,
        transactionDate: data.transactionDate,
        tx,
      });

      return row;
    });
  } finally {
    activeMovements.delete(customerId);
  }
}

export async function reverseGoldMovement(movementId: string): Promise<GoldMovementRow> {
  return withTransaction(async (tx) => {
    const row = tx.gold_movements.find((m) => m.id === movementId);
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
    row.reversed_at = nowIso();

    await insertLedgerEntry({
      customerId: row.customer_id,
      transactionType: 'REVERSAL',
      referenceId: movementId,
      gramsDeltaScaled: delta,
      balanceAfterScaled: restored,
      transactionDate: row.transaction_date,
      tx,
    });

    return { ...row };
  });
}

export async function getGoldMovement(movementId: string, tx?: GoldLedgerDbState): Promise<GoldMovementRow> {
  const db = getStore(tx);
  const row = db.gold_movements.find((m) => m.id === movementId);
  if (!row) throw new AppError('NOT_FOUND', 'Gold transaction not found.');
  return row;
}

export async function getCustomerGoldMovementTotals(
  customerId: string,
  tx?: GoldLedgerDbState,
): Promise<GoldMovementTotals> {
  const db = getStore(tx);
  let actualGivenScaled = 0;
  let creditedGivenScaled = 0;
  let returnedScaled = 0;
  let givenCount = 0;
  let returnedCount = 0;

  for (const row of db.gold_movements) {
    if (row.customer_id !== customerId || row.reversed_at) continue;
    if (row.movement_type === 'GOLD_GIVEN') {
      actualGivenScaled += Number(row.actual_grams_scaled || 0);
      creditedGivenScaled += Number(row.credited_grams_scaled || 0);
      givenCount += 1;
    } else if (row.movement_type === 'GOLD_RETURNED') {
      returnedScaled += Number(row.credited_grams_scaled || 0);
      returnedCount += 1;
    }
  }

  return {
    actualGivenScaled,
    creditedGivenScaled,
    returnedScaled,
    givenCount,
    returnedCount,
  };
}
