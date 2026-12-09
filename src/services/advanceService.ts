import { AdvanceRow, getStore, GoldLedgerDbState, withTransaction } from '../database/webStore';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso } from '../utils/dateUtils';
import { toSafeNumber } from '../utils/goldCalculations';
import { validateAdvanceInput } from '../utils/validation';
import { assertActiveCustomer } from './customerService';

export interface AdvanceSummary {
  availablePaise: number;
  depositedPaise: number;
  consumedPaise: number;
  reversedPaise: number;
}

export async function getAdvanceSummary(customerId: string, tx?: GoldLedgerDbState): Promise<AdvanceSummary> {
  const db = getStore(tx);
  const rows = db.advance_transactions.filter((r) => r.customer_id === customerId);
  let depositedPaise = 0;
  let consumedPaise = 0;
  let reversedPaise = 0;

  for (const row of rows) {
    const amount = Number(row.amount_paise);
    if (row.transaction_type === 'DEPOSIT') depositedPaise += amount;
    if (row.transaction_type === 'CONSUMPTION') consumedPaise += amount;
    if (row.transaction_type === 'REVERSAL') reversedPaise += amount;
  }

  return {
    availablePaise: depositedPaise + reversedPaise - consumedPaise,
    depositedPaise,
    consumedPaise,
    reversedPaise,
  };
}

export async function addAdvance(input: {
  customerId: string;
  amount: string;
  transactionDate: string;
  paymentMethod: string;
  notes?: string;
}): Promise<{ record: AdvanceRow; summary: AdvanceSummary }> {
  const data = validateAdvanceInput(input);
  return withTransaction(async (tx) => {
    await assertActiveCustomer(input.customerId, tx);
    const id = createId();
    const record: AdvanceRow = {
      id,
      customer_id: input.customerId,
      transaction_type: 'DEPOSIT',
      amount_paise: toSafeNumber(data.amountPaise, 'Advance amount'),
      transaction_date: data.transactionDate,
      conversion_id: null,
      payment_method: data.paymentMethod,
      notes: data.notes,
      created_at: nowIso(),
    };
    tx.advance_transactions.push(record);
    const summary = await getAdvanceSummary(input.customerId, tx);
    return { record, summary };
  });
}

export async function listAdvances(customerId: string, tx?: GoldLedgerDbState): Promise<AdvanceRow[]> {
  const db = getStore(tx);
  return db.advance_transactions
    .filter((row) => row.customer_id === customerId)
    .sort((a, b) => {
      if (a.transaction_date !== b.transaction_date) {
        return b.transaction_date.localeCompare(a.transaction_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });
}

export async function getAdvance(advanceId: string, tx?: GoldLedgerDbState): Promise<AdvanceRow> {
  const db = getStore(tx);
  const row = db.advance_transactions.find((r) => r.id === advanceId);
  if (!row) throw new AppError('NOT_FOUND', 'Advance record not found.');
  return row;
}
