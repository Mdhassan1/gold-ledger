import { CustomerRow, getStore, GoldLedgerDbState } from '../database/webStore';
import { AppError } from '../utils/errors';
import { formatDisplayDate, periodRange, todayISODate } from '../utils/dateUtils';
import { formatGrams, formatINR, readStoredInteger } from '../utils/goldCalculations';
import { paymentMethodLabel } from '../utils/constants';
import { buildTextPdf } from '../utils/textPdf';
import { getIncomeSummary } from './incomeService';
import { getAdvanceSummary } from './advanceService';
import { listCustomers } from './customerService';
import { downloadFile } from './fileStore';

function balanceOn(
  db: GoldLedgerDbState,
  customerId: string,
  openingScaled: number,
  boundary: string,
  inclusive: boolean,
): number {
  const entries = db.gold_ledger
    .map((entry, idx) => ({ entry, idx }))
    .filter(({ entry }) => {
      if (entry.customer_id !== customerId) return false;
      return inclusive ? entry.transaction_date <= boundary : entry.transaction_date < boundary;
    })
    .sort((a, b) => {
      if (a.entry.transaction_date !== b.entry.transaction_date) {
        return b.entry.transaction_date.localeCompare(a.entry.transaction_date);
      }
      if (a.entry.created_at !== b.entry.created_at) {
        return b.entry.created_at.localeCompare(a.entry.created_at);
      }
      return b.idx - a.idx;
    });

  if (!entries.length) return readStoredInteger(openingScaled, 'Opening gold');
  return readStoredInteger(entries[0].entry.balance_after_scaled, 'Gold balance');
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function buildMonthStatement({
  customerId = null,
  month = todayISODate(),
}: {
  customerId?: string | null;
  month?: string;
} = {}) {
  const range = periodRange('month', month);
  const db = getStore();
  let customers: CustomerRow[];
  if (customerId) {
    const row = db.customers.find((c) => c.id === customerId);
    if (!row) throw new AppError('NOT_FOUND', 'Customer not found.');
    customers = [row];
  } else {
    customers = await listCustomers('');
  }

  const inRange = (d: string) => d >= range.start && d <= range.end;
  const sections = [];

  for (const customer of customers) {
    const opening = balanceOn(db, customer.id, customer.opening_gold_grams, range.start, false);
    const closing = balanceOn(db, customer.id, customer.opening_gold_grams, range.end, true);
    const income = db.income_transactions
      .filter((r) => r.customer_id === customer.id && inRange(r.payment_date))
      .sort((a, b) => a.payment_date.localeCompare(b.payment_date) || a.created_at.localeCompare(b.created_at));
    const advances = db.advance_transactions
      .filter((r) => r.customer_id === customer.id && inRange(r.transaction_date))
      .sort((a, b) => a.transaction_date.localeCompare(b.transaction_date) || a.created_at.localeCompare(b.created_at));
    const conversions = db.gold_conversions
      .filter((r) => r.customer_id === customer.id && inRange(r.conversion_date))
      .sort((a, b) => a.conversion_date.localeCompare(b.conversion_date) || a.created_at.localeCompare(b.created_at));
    const incomeSummary = await getIncomeSummary(customer.id);
    const advanceSummary = await getAdvanceSummary(customer.id);
    sections.push({
      customer,
      openingScaled: opening,
      closingScaled: closing,
      income,
      advances,
      conversions,
      currentUnconvertedPaise: incomeSummary.unconvertedPaise,
      currentAdvancePaise: advanceSummary.availablePaise,
    });
  }

  const periodIncome = sections.reduce(
    (sum, section) => sum + section.income.reduce((inner, row) => inner + row.amount_paise, 0),
    0,
  );
  const periodDeposits = sections.reduce(
    (sum, section) =>
      sum +
      section.advances
        .filter((row) => row.transaction_type === 'DEPOSIT')
        .reduce((inner, row) => inner + row.amount_paise, 0),
    0,
  );
  const periodUsed = sections.reduce(
    (sum, section) =>
      sum +
      section.advances
        .filter((row) => row.transaction_type === 'CONSUMPTION')
        .reduce((inner, row) => inner + row.amount_paise, 0),
    0,
  );
  return { range, sections, periodIncome, periodDeposits, periodUsed };
}

export function statementToLines(statement: Awaited<ReturnType<typeof buildMonthStatement>>): string[] {
  const lines = [
    'GoldLedger monthly statement',
    statement.range.label,
    `${statement.range.start} to ${statement.range.end}`,
    'Local report. Advance deposits are listed separately from income.',
    '',
    `Period income: ${formatINR(statement.periodIncome)}`,
    `Period advance deposits: ${formatINR(statement.periodDeposits)}`,
    `Period advance used: ${formatINR(statement.periodUsed)}`,
    '',
  ];
  if (!statement.sections.length) {
    lines.push('No customers in this report.');
    return lines;
  }
  statement.sections.forEach((section) => {
    const customer = section.customer;
    lines.push('------------------------------------------------------------');
    lines.push(customer.name);
    lines.push(`Phone: ${customer.phone || '-'}`);
    if (customer.address) lines.push(`Address: ${customer.address}`);
    lines.push(`Gold at start of month: ${formatGrams(section.openingScaled)}`);
    lines.push(`Gold at end of month: ${formatGrams(section.closingScaled)}`);
    lines.push(`Current unconverted income: ${formatINR(section.currentUnconvertedPaise)} (not limited to this month)`);
    lines.push(`Current available advance: ${formatINR(section.currentAdvancePaise)}`);
    lines.push('');
    lines.push('Income');
    if (!section.income.length) lines.push('  None');
    section.income.forEach((row) => {
      lines.push(
        `  ${row.payment_date}  ${formatINR(row.amount_paise)}  ${paymentMethodLabel(row.payment_method)}  ${row.conversion_status}${row.notes ? `  ${row.notes}` : ''}`,
      );
    });
    lines.push('Advance');
    if (!section.advances.length) lines.push('  None');
    section.advances.forEach((row) => {
      lines.push(`  ${row.transaction_date}  ${row.transaction_type}  ${formatINR(row.amount_paise)}${row.notes ? `  ${row.notes}` : ''}`);
    });
    lines.push('Gold conversions');
    if (!section.conversions.length) lines.push('  None');
    section.conversions.forEach((row) => {
      const reversed = row.reversed_at ? ' REVERSED' : '';
      lines.push(
        `  ${row.conversion_date}  ${formatINR(row.total_amount_paise)} at ${formatINR(row.gold_rate_paise_per_gram)}/g  ${formatGrams(row.previous_balance_scaled)} -> ${formatGrams(row.new_balance_scaled)}  converted ${formatGrams(row.converted_grams_scaled)}${reversed}`,
      );
    });
    lines.push('');
  });
  return lines;
}

export function statementToCsv(statement: Awaited<ReturnType<typeof buildMonthStatement>>): string {
  const rows: string[][] = [
    ['Customer', 'Phone', 'Date', 'Type', 'Detail', 'Amount', 'Grams', 'Gold rate', 'Status', 'Notes'],
  ];
  statement.sections.forEach((section) => {
    const name = section.customer.name;
    const phone = section.customer.phone || '';
    rows.push([name, phone, statement.range.start, 'Opening gold', 'Balance before this month', '', formatGrams(section.openingScaled, { withUnit: false }), '', '', '']);
    rows.push([name, phone, statement.range.end, 'Closing gold', 'Balance at month end', '', formatGrams(section.closingScaled, { withUnit: false }), '', '', '']);
    rows.push([name, phone, '', 'Current unconverted income', 'Not limited to this month', formatINR(section.currentUnconvertedPaise), '', '', '', '']);
    section.income.forEach((row) => {
      rows.push([name, phone, row.payment_date, 'Income', paymentMethodLabel(row.payment_method), formatINR(row.amount_paise), '', '', row.conversion_status, row.notes || '']);
    });
    section.advances.forEach((row) => {
      rows.push([name, phone, row.transaction_date, 'Advance', row.transaction_type, formatINR(row.amount_paise), '', '', row.transaction_type, row.notes || '']);
    });
    section.conversions.forEach((row) => {
      rows.push([
        name,
        phone,
        row.conversion_date,
        'Gold conversion',
        `${formatGrams(row.previous_balance_scaled)} to ${formatGrams(row.new_balance_scaled)}`,
        formatINR(row.total_amount_paise),
        formatGrams(row.converted_grams_scaled, { withUnit: false }),
        formatINR(row.gold_rate_paise_per_gram),
        row.reversed_at ? 'REVERSED' : 'COMPLETED',
        row.notes || '',
      ]);
    });
  });
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

export async function shareMonthStatement({
  customerId = null,
  month = todayISODate(),
  format = 'pdf',
}: {
  customerId?: string | null;
  month?: string;
  format?: 'pdf' | 'csv';
} = {}) {
  const statement = await buildMonthStatement({ customerId, month });
  const slug = customerId ? 'customer' : 'all-customers';
  const filename = format === 'pdf'
    ? `GoldLedger-${statement.range.start.slice(0, 7)}-${slug}.pdf`
    : `GoldLedger-${statement.range.start.slice(0, 7)}-${slug}.csv`;
  const contents = format === 'pdf'
    ? buildTextPdf(statementToLines(statement))
    : statementToCsv(statement);
  downloadFile(
    filename,
    contents,
    format === 'pdf' ? 'application/pdf' : 'text/csv;charset=utf-8',
  );
  return { filename, statement };
}

export function formatStatementDate(isoDate: string): string {
  return formatDisplayDate(isoDate);
}
