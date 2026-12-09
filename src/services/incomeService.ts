import { getStore, GoldLedgerDbState, IncomeRow, withTransaction } from '../database/webStore';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso } from '../utils/dateUtils';
import { toSafeNumber } from '../utils/goldCalculations';
import { validateIncomeInput } from '../utils/validation';
import { assertActiveCustomer } from './customerService';

export interface IncomeSummary {
  totalPaise: number;
  unconvertedPaise: number;
  convertedPaise: number;
  paymentCount: number;
  unconvertedCount: number;
  reconciles: boolean;
}

export async function addIncome(input: {
  customerId: string;
  amount: string;
  paymentDate: string;
  paymentMethod: string;
  notes?: string;
}): Promise<IncomeRow> {
  const data = validateIncomeInput(input);
  return withTransaction(async (tx) => {
    await assertActiveCustomer(input.customerId, tx);
    const id = createId();
    const record: IncomeRow = {
      id,
      customer_id: input.customerId,
      amount_paise: toSafeNumber(data.amountPaise, 'Income amount'),
      payment_date: data.paymentDate,
      payment_method: data.paymentMethod,
      notes: data.notes,
      conversion_status: 'UNCONVERTED',
      conversion_id: null,
      created_at: nowIso(),
    };
    tx.income_transactions.push(record);
    return record;
  });
}

export async function listIncome(
  customerId: string,
  options: { status?: string; paymentDate?: string | null } = {},
  tx?: GoldLedgerDbState,
): Promise<IncomeRow[]> {
  const db = getStore(tx);
  const status = options.status && options.status !== 'ALL' ? options.status : null;
  const paymentDate = options.paymentDate || null;

  return db.income_transactions
    .filter((row) => row.customer_id === customerId)
    .filter((row) => !status || row.conversion_status === status)
    .filter((row) => !paymentDate || row.payment_date === paymentDate)
    .sort((a, b) => {
      if (a.payment_date !== b.payment_date) {
        return b.payment_date.localeCompare(a.payment_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });
}

export async function listUnconvertedIncome(customerId: string, tx?: GoldLedgerDbState): Promise<IncomeRow[]> {
  const db = getStore(tx);
  return db.income_transactions
    .filter((row) => row.customer_id === customerId && row.conversion_status === 'UNCONVERTED')
    .sort((a, b) => {
      if (a.payment_date !== b.payment_date) {
        return a.payment_date.localeCompare(b.payment_date);
      }
      return a.created_at.localeCompare(b.created_at);
    });
}

export async function getIncomeSummary(customerId: string, tx?: GoldLedgerDbState): Promise<IncomeSummary> {
  const db = getStore(tx);
  const rows = db.income_transactions.filter((row) => row.customer_id === customerId);
  let totalPaise = 0;
  let convertedPaise = 0;
  let unconvertedPaise = 0;
  let unconvertedCount = 0;

  for (const row of rows) {
    const amount = Number(row.amount_paise);
    totalPaise += amount;
    if (row.conversion_status === 'CONVERTED') {
      convertedPaise += amount;
    } else {
      unconvertedPaise += amount;
      unconvertedCount += 1;
    }
  }

  return {
    totalPaise,
    unconvertedPaise,
    convertedPaise,
    paymentCount: rows.length,
    unconvertedCount,
    reconciles: totalPaise === convertedPaise + unconvertedPaise,
  };
}

function requireUnconverted(incomeId: string, customerId: string, tx: GoldLedgerDbState): IncomeRow {
  const row = tx.income_transactions.find((r) => r.id === incomeId && r.customer_id === customerId);
  if (!row) throw new AppError('NOT_FOUND', 'Income record not found.');
  if (row.conversion_status !== 'UNCONVERTED' || row.conversion_id) {
    throw new AppError('ALREADY_CONVERTED', 'Converted income cannot be changed. Reverse the gold conversion instead.');
  }
  return row;
}

export async function updateUnconvertedIncome(input: {
  incomeId: string;
  customerId: string;
  amount: string;
  paymentDate: string;
  paymentMethod: string;
  notes?: string;
}): Promise<IncomeRow> {
  const data = validateIncomeInput(input);
  return withTransaction(async (tx) => {
    await assertActiveCustomer(input.customerId, tx);
    const row = requireUnconverted(input.incomeId, input.customerId, tx);
    row.amount_paise = toSafeNumber(data.amountPaise, 'Income amount');
    row.payment_date = data.paymentDate;
    row.payment_method = data.paymentMethod;
    row.notes = data.notes;
    return { ...row };
  });
}

export async function deleteUnconvertedIncome(incomeId: string, customerId: string): Promise<IncomeSummary> {
  return withTransaction(async (tx) => {
    requireUnconverted(incomeId, customerId, tx);
    tx.income_transactions = tx.income_transactions.filter(
      (r) => !(r.id === incomeId && r.customer_id === customerId && r.conversion_status === 'UNCONVERTED'),
    );
    return getIncomeSummary(customerId, tx);
  });
}

export async function getIncome(incomeId: string, tx?: GoldLedgerDbState): Promise<IncomeRow> {
  const db = getStore(tx);
  const row = db.income_transactions.find((r) => r.id === incomeId);
  if (!row) throw new AppError('NOT_FOUND', 'Income record not found.');
  return row;
}
