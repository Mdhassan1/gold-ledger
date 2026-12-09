import { getDatabase } from '../database/connection';
import { AppError } from '../utils/errors';
import { formatDisplayDate, periodRange, todayISODate } from '../utils/dateUtils';
import { formatGrams, formatINR, formatPercentage, readStoredInteger } from '../utils/goldCalculations';
import { paymentMethodLabel } from '../utils/constants';
import { buildTextPdf } from '../utils/textPdf';
import { getIncomeSummary } from './incomeService';
import { getAdvanceSummary } from './advanceService';
import { listCustomers } from './customerService';
import { getFileStore } from './fileStore';

async function balanceOn(db, customerId, openingScaled, boundary, inclusive) {
  const op = inclusive ? '<=' : '<';
  const row = await db.get(
    `SELECT balance_after_scaled
     FROM gold_ledger
     WHERE customer_id = ? AND transaction_date ${op} ?
     ORDER BY transaction_date DESC, created_at DESC, rowid DESC
     LIMIT 1`,
    [customerId, boundary],
  );
  if (!row) return readStoredInteger(openingScaled, 'Opening gold');
  return readStoredInteger(row.balance_after_scaled, 'Gold balance');
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function buildMonthStatement({ customerId = null, month = todayISODate() } = {}) {
  const range = periodRange('month', month);
  const db = getDatabase();
  let customers;
  if (customerId) {
    const row = await db.get('SELECT * FROM customers WHERE id = ?', [customerId]);
    if (!row) throw new AppError('NOT_FOUND', 'Customer not found.');
    customers = [row];
  } else {
    customers = await listCustomers('');
  }

  const sections = [];
  for (const customer of customers) {
    const opening = await balanceOn(db, customer.id, customer.opening_gold_grams, range.start, false);
    const closing = await balanceOn(db, customer.id, customer.opening_gold_grams, range.end, true);
    const [income, advances, conversions, movements, incomeSummary, advanceSummary] = await Promise.all([
      db.all(
        `SELECT * FROM income_transactions
         WHERE customer_id = ? AND payment_date >= ? AND payment_date <= ?
         ORDER BY payment_date ASC, created_at ASC`,
        [customer.id, range.start, range.end],
      ),
      db.all(
        `SELECT * FROM advance_transactions
         WHERE customer_id = ? AND transaction_date >= ? AND transaction_date <= ?
         ORDER BY transaction_date ASC, created_at ASC`,
        [customer.id, range.start, range.end],
      ),
      db.all(
        `SELECT * FROM gold_conversions
         WHERE customer_id = ? AND conversion_date >= ? AND conversion_date <= ?
         ORDER BY conversion_date ASC, created_at ASC`,
        [customer.id, range.start, range.end],
      ),
      db.all(
        `SELECT * FROM gold_movements
         WHERE customer_id = ? AND transaction_date >= ? AND transaction_date <= ?
         ORDER BY transaction_date ASC, created_at ASC`,
        [customer.id, range.start, range.end],
      ),
      getIncomeSummary(customer.id, db),
      getAdvanceSummary(customer.id, db),
    ]);

    sections.push({
      customer,
      openingScaled: opening,
      closingScaled: closing,
      income,
      advances,
      conversions,
      movements,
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

export function statementToLines(statement) {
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
    lines.push('Gold given & returned');
    if (!section.movements?.length) lines.push('  None');
    (section.movements || []).forEach((row) => {
      const reversed = row.reversed_at ? ' REVERSED' : '';
      if (row.movement_type === 'GOLD_GIVEN') {
        lines.push(
          `  ${row.transaction_date}  Gold Given (${row.mode})  Actual ${formatGrams(row.actual_grams_scaled)} x ${formatPercentage(row.percentage_bps)} = +${formatGrams(row.credited_grams_scaled)}  Balance ${formatGrams(row.new_balance_scaled)}${reversed}`,
        );
      } else {
        lines.push(
          `  ${row.transaction_date}  Gold Returned  -${formatGrams(row.credited_grams_scaled)}  Balance ${formatGrams(row.new_balance_scaled)}${reversed}`,
        );
      }
    });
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

export function statementToCsv(statement) {
  const rows = [
    ['Customer', 'Phone', 'Date', 'Type', 'Detail', 'Amount', 'Grams', 'Gold rate', 'Status', 'Notes'],
  ];
  statement.sections.forEach((section) => {
    const name = section.customer.name;
    const phone = section.customer.phone || '';
    rows.push([name, phone, statement.range.start, 'Opening gold', 'Balance before this month', '', formatGrams(section.openingScaled, { withUnit: false }), '', '', '']);
    rows.push([name, phone, statement.range.end, 'Closing gold', 'Balance at month end', '', formatGrams(section.closingScaled, { withUnit: false }), '', '', '']);
    rows.push([name, phone, '', 'Current unconverted income', 'Not limited to this month', formatINR(section.currentUnconvertedPaise), '', '', '', '']);
    (section.movements || []).forEach((row) => {
      rows.push([
        name,
        phone,
        row.transaction_date,
        row.movement_type === 'GOLD_GIVEN' ? 'Gold Given' : 'Gold Returned',
        row.movement_type === 'GOLD_GIVEN'
          ? `${row.mode} (${formatGrams(row.actual_grams_scaled)} x ${formatPercentage(row.percentage_bps)})`
          : 'Direct gram settlement',
        '',
        formatGrams(row.credited_grams_scaled, { withUnit: false }),
        '',
        row.reversed_at ? 'REVERSED' : 'COMPLETED',
        row.notes || '',
      ]);
    });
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

export async function shareMonthStatement({ customerId = null, month = todayISODate(), format = 'pdf' } = {}) {
  const statement = await buildMonthStatement({ customerId, month });
  const slug = customerId ? 'customer' : 'all-customers';
  const filename = format === 'pdf'
    ? `GoldLedger-${statement.range.start.slice(0, 7)}-${slug}.pdf`
    : `GoldLedger-${statement.range.start.slice(0, 7)}-${slug}.csv`;
  const contents = format === 'pdf'
    ? buildTextPdf(statementToLines(statement))
    : statementToCsv(statement);
  const uri = await getFileStore().writeTextFile(filename, contents);
  const Sharing = require('expo-sharing');
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: format === 'pdf' ? 'application/pdf' : 'text/csv',
      dialogTitle: 'Share monthly statement',
    });
  }
  return { filename, uri, statement };
}

export function formatStatementDate(isoDate) {
  return formatDisplayDate(isoDate);
}
