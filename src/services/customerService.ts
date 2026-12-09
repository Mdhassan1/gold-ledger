import { CustomerRow, getStore, GoldLedgerDbState, persistStore, withTransaction } from '../database/webStore';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { nowIso, todayISODate } from '../utils/dateUtils';
import { toSafeNumber } from '../utils/goldCalculations';
import { validateCustomerInput } from '../utils/validation';

export interface CustomerSummaryRow extends CustomerRow {
  gold_balance_scaled: number;
  advance_balance_paise: number;
  last_payment_date: string | null;
}

function enrichCustomer(customer: CustomerRow, db: GoldLedgerDbState): CustomerSummaryRow {
  const ledgerEntries = db.gold_ledger
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry }) => entry.customer_id === customer.id)
    .sort((a, b) => {
      if (a.entry.created_at !== b.entry.created_at) {
        return b.entry.created_at.localeCompare(a.entry.created_at);
      }
      return b.idx - a.idx;
    });

  const goldBalanceScaled = ledgerEntries.length
    ? Number(ledgerEntries[0].entry.balance_after_scaled)
    : Number(customer.opening_gold_grams);

  const advanceBalancePaise = db.advance_transactions
    .filter((a) => a.customer_id === customer.id)
    .reduce((sum, a) => {
      if (a.transaction_type === 'DEPOSIT' || a.transaction_type === 'REVERSAL') {
        return sum + Number(a.amount_paise);
      }
      if (a.transaction_type === 'CONSUMPTION') {
        return sum - Number(a.amount_paise);
      }
      return sum;
    }, 0);

  const paymentDates: string[] = [];
  for (const row of db.income_transactions) {
    if (row.customer_id === customer.id) paymentDates.push(row.payment_date);
  }
  for (const row of db.advance_transactions) {
    if (row.customer_id === customer.id && row.transaction_type === 'DEPOSIT') {
      paymentDates.push(row.transaction_date);
    }
  }
  paymentDates.sort((a, b) => b.localeCompare(a));

  return {
    ...customer,
    gold_balance_scaled: goldBalanceScaled,
    advance_balance_paise: advanceBalancePaise,
    last_payment_date: paymentDates[0] ?? null,
  };
}

function findPhoneDuplicate(
  normalizedPhone: string | null,
  excludeId: string | null,
  db: GoldLedgerDbState,
): CustomerRow | null {
  if (!normalizedPhone) return null;
  return (
    db.customers.find(
      (c) => c.normalized_phone === normalizedPhone && c.is_archived === 0 && c.id !== (excludeId || ''),
    ) || null
  );
}

export async function getCustomer(customerId: string, tx?: GoldLedgerDbState): Promise<CustomerSummaryRow> {
  const db = getStore(tx);
  const row = db.customers.find((c) => c.id === customerId);
  if (!row) {
    throw new AppError('NOT_FOUND', 'Customer not found.');
  }
  return enrichCustomer(row, db);
}

export async function assertActiveCustomer(customerId: string, tx?: GoldLedgerDbState): Promise<CustomerSummaryRow> {
  const customer = await getCustomer(customerId, tx);
  if (customer.is_archived) {
    throw new AppError('ARCHIVED', 'This customer is archived. Restore the customer before adding transactions.');
  }
  return customer;
}

export async function listCustomers(
  query = '',
  { includeArchived = false }: { includeArchived?: boolean } = {},
  tx?: GoldLedgerDbState,
): Promise<CustomerSummaryRow[]> {
  const db = getStore(tx);
  const trimmed = String(query || '').trim().toLowerCase();
  const digits = trimmed.replace(/\D/g, '');

  return db.customers
    .filter((c) => includeArchived || c.is_archived === 0)
    .filter((c) => {
      if (!trimmed) return true;
      const nameMatch = c.name.toLowerCase().includes(trimmed);
      const phoneMatch = (c.phone || '').toLowerCase().includes(trimmed);
      const normMatch = digits ? (c.normalized_phone || '').includes(digits) : false;
      return nameMatch || phoneMatch || normMatch;
    })
    .sort((a, b) => {
      if (a.is_archived !== b.is_archived) return a.is_archived - b.is_archived;
      const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp;
      return a.id.localeCompare(b.id);
    })
    .map((c) => enrichCustomer(c, db));
}

export async function createCustomer(input: Record<string, unknown>): Promise<CustomerSummaryRow> {
  const data = validateCustomerInput(input, { requireFinancial: true }) as {
    name: string;
    phone: string | null;
    normalizedPhone: string | null;
    address: string | null;
    notes: string | null;
    openingGoldScaled: bigint;
    openingAdvancePaise: bigint;
  };
  return withTransaction(async (tx) => {
    const duplicate = findPhoneDuplicate(data.normalizedPhone, null, tx);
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

    tx.customers.push({
      id,
      name: data.name,
      phone: data.phone,
      normalized_phone: data.normalizedPhone,
      address: data.address,
      notes: data.notes,
      opening_gold_grams: opening,
      created_at: timestamp,
      updated_at: timestamp,
      is_archived: 0,
    });

    tx.gold_ledger.push({
      id: createId(),
      customer_id: id,
      transaction_type: 'OPENING',
      reference_id: id,
      grams_delta_scaled: opening,
      balance_after_scaled: opening,
      transaction_date: todayISODate(),
      created_at: timestamp,
    });

    if (advance > 0) {
      tx.advance_transactions.push({
        id: createId(),
        customer_id: id,
        transaction_type: 'DEPOSIT',
        amount_paise: advance,
        transaction_date: todayISODate(),
        conversion_id: null,
        payment_method: 'CASH',
        notes: 'Opening advance',
        created_at: timestamp,
      });
    }

    return getCustomer(id, tx);
  });
}

export async function updateCustomer(input: Record<string, unknown> & { id: string }): Promise<CustomerSummaryRow> {
  const data = validateCustomerInput(input);
  return withTransaction(async (tx) => {
    const existing = tx.customers.find((c) => c.id === input.id);
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Customer not found.');
    }
    const duplicate = findPhoneDuplicate(data.normalizedPhone, input.id, tx);
    if (duplicate && !input.confirmDuplicate) {
      throw new AppError(
        'DUPLICATE_PHONE',
        `${duplicate.name} already uses this mobile number. Save this change anyway?`,
        { existingName: duplicate.name },
      );
    }
    existing.name = data.name;
    existing.phone = data.phone;
    existing.normalized_phone = data.normalizedPhone;
    existing.address = data.address;
    existing.notes = data.notes;
    existing.updated_at = nowIso();
    return getCustomer(input.id, tx);
  });
}

export async function setCustomerArchived(customerId: string, archived: boolean): Promise<CustomerSummaryRow> {
  const db = getStore();
  const existing = db.customers.find((c) => c.id === customerId);
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Customer not found.');
  }
  existing.is_archived = archived ? 1 : 0;
  existing.updated_at = nowIso();
  persistStore(db);
  return getCustomer(customerId);
}
