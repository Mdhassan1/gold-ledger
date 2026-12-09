import { getDatabase } from '../database/connection';
import { AppError } from '../utils/errors';
import { eachDate, formatDisplayDate, monthKey, periodRange, resolveDateRange, todayISODate } from '../utils/dateUtils';
import { readStoredInteger } from '../utils/goldCalculations';
import { getGoldBalance } from './ledgerService';
import { getFileStore } from './fileStore';

export async function getHomeSummary(today = todayISODate()) {
  const db = getDatabase();
  const activeCustomers = await db.all('SELECT id FROM customers WHERE is_archived = 0');
  let pending = 0;
  let excess = 0;
  for (const customer of activeCustomers) {
    const balance = await getGoldBalance(customer.id, db);
    if (balance > 0) pending += balance;
    if (balance < 0) excess += -balance;
  }
  const incomeRow = await db.get(
    'SELECT COALESCE(SUM(amount_paise), 0) AS total FROM income_transactions WHERE payment_date = ?',
    [today],
  );
  return {
    totalCustomers: activeCustomers.length,
    pendingScaled: pending,
    excessScaled: excess,
    netScaled: pending - excess,
    todayIncomePaise: Number(incomeRow?.total || 0),
  };
}

export async function getReports({
  preset = 'today',
  start,
  end,
  today = todayISODate(),
  period,
  anchor,
  customerId = null,
} = {}) {
  const range = period
    ? periodRange(period, anchor || today)
    : resolveDateRange(preset, { today, start, end });
  const db = getDatabase();

  const scopedCustomer = customerId
    ? await db.get('SELECT * FROM customers WHERE id = ?', [customerId])
    : null;
  if (customerId && !scopedCustomer) {
    throw new AppError('NOT_FOUND', 'Customer not found.');
  }

  const scopedCustomers = customerId
    ? [scopedCustomer]
    : await db.all('SELECT * FROM customers WHERE is_archived = 0');

  let owing = 0;
  let excessCustomers = 0;
  let settled = 0;
  let pendingScaled = 0;
  let excessScaled = 0;

  for (const customer of scopedCustomers) {
    const balance = await getGoldBalance(customer.id, db);
    if (balance > 0) {
      owing += 1;
      pendingScaled += balance;
    } else if (balance < 0) {
      excessCustomers += 1;
      excessScaled += -balance;
    } else {
      settled += 1;
    }
  }

  const customerWhere = customerId ? 'AND customer_id = ?' : '';
  const customerParams = customerId ? [customerId] : [];
  const periodParams = [range.start, range.end, ...customerParams];

  const [incomeRows, advPeriodRows, conversionRows, movementRows, allCustomers] = await Promise.all([
    db.all(
      `SELECT * FROM income_transactions WHERE payment_date >= ? AND payment_date <= ? ${customerWhere}`,
      periodParams,
    ),
    db.all(
      `SELECT * FROM advance_transactions WHERE transaction_date >= ? AND transaction_date <= ? ${customerWhere}`,
      periodParams,
    ),
    db.all(
      `SELECT * FROM gold_conversions WHERE conversion_date >= ? AND conversion_date <= ? ${customerWhere}`,
      periodParams,
    ),
    db.all(
      `SELECT * FROM gold_movements WHERE transaction_date >= ? AND transaction_date <= ? ${customerWhere}`,
      periodParams,
    ),
    db.all('SELECT id, name FROM customers'),
  ]);

  const incomeTotal = incomeRows.reduce((s, r) => s + Number(r.amount_paise), 0);
  const incomeUnconverted = incomeRows
    .filter((r) => r.conversion_status === 'UNCONVERTED')
    .reduce((s, r) => s + Number(r.amount_paise), 0);
  const incomeConverted = incomeRows
    .filter((r) => r.conversion_status === 'CONVERTED')
    .reduce((s, r) => s + Number(r.amount_paise), 0);

  const dailyMap = new Map();
  const monthlyMap = new Map();
  for (const row of incomeRows) {
    dailyMap.set(row.payment_date, (dailyMap.get(row.payment_date) || 0) + Number(row.amount_paise));
    const m = row.payment_date.slice(0, 7);
    const cur = monthlyMap.get(m) || { paise: 0, count: 0 };
    cur.paise += Number(row.amount_paise);
    cur.count += 1;
    monthlyMap.set(m, cur);
  }

  const deposited = advPeriodRows
    .filter((a) => a.transaction_type === 'DEPOSIT')
    .reduce((s, a) => s + Number(a.amount_paise), 0);
  const consumed = advPeriodRows
    .filter((a) => a.transaction_type === 'CONSUMPTION')
    .reduce((s, a) => s + Number(a.amount_paise), 0);
  const reversed = advPeriodRows
    .filter((a) => a.transaction_type === 'REVERSAL')
    .reduce((s, a) => s + Number(a.amount_paise), 0);

  const activeIds = scopedCustomers.map((c) => c.id);
  let outstandingAdvance = 0;
  if (activeIds.length) {
    const placeholders = activeIds.map(() => '?').join(', ');
    const advAgg = await db.get(
      `SELECT COALESCE(SUM(
        CASE
          WHEN transaction_type IN ('DEPOSIT', 'REVERSAL') THEN amount_paise
          WHEN transaction_type = 'CONSUMPTION' THEN -amount_paise
          ELSE 0
        END
      ), 0) AS total
      FROM advance_transactions
      WHERE customer_id IN (${placeholders})`,
      activeIds,
    );
    outstandingAdvance = Number(advAgg?.total || 0);
  }

  const unconvertedAgg = await db.get(
    `SELECT COALESCE(SUM(amount_paise), 0) AS total
     FROM income_transactions
     WHERE conversion_status = 'UNCONVERTED' ${customerWhere}`,
    customerParams,
  );
  const unconvertedOutstanding = Number(unconvertedAgg?.total || 0);

  const completedConversions = conversionRows.filter((g) => !g.reversed_at);
  const convertedScaled = completedConversions.reduce((s, g) => s + Number(g.converted_grams_scaled), 0);

  const customerNameById = new Map(allCustomers.map((c) => [c.id, c.name]));

  const transactions = [
    ...incomeRows.map((i) => ({
      id: i.id,
      kind: 'INCOME',
      transaction_date: i.payment_date,
      amount_paise: i.amount_paise,
      grams_scaled: null,
      status: i.conversion_status,
      payment_method: i.payment_method,
      notes: i.notes,
      created_at: i.created_at,
      conversion_id: i.conversion_id,
      customer_name: customerNameById.get(i.customer_id) || '',
    })),
    ...advPeriodRows.map((a) => ({
      id: a.id,
      kind: 'ADVANCE',
      transaction_date: a.transaction_date,
      amount_paise: a.amount_paise,
      grams_scaled: null,
      status: a.transaction_type,
      payment_method: a.payment_method,
      notes: a.notes,
      created_at: a.created_at,
      conversion_id: a.conversion_id,
      customer_name: customerNameById.get(a.customer_id) || '',
    })),
    ...conversionRows.map((g) => ({
      id: g.id,
      kind: 'CONVERSION',
      transaction_date: g.conversion_date,
      amount_paise: g.total_amount_paise,
      grams_scaled: g.converted_grams_scaled,
      rate_paise_per_gram: g.gold_rate_paise_per_gram,
      balance_after_scaled: g.new_balance_scaled,
      status: g.reversed_at ? 'REVERSED' : 'COMPLETED',
      payment_method: null,
      notes: g.notes,
      created_at: g.created_at,
      conversion_id: null,
      customer_name: customerNameById.get(g.customer_id) || '',
    })),
    ...movementRows.map((m) => ({
      id: m.id,
      kind: m.movement_type,
      transaction_date: m.transaction_date,
      amount_paise: 0,
      grams_scaled: m.credited_grams_scaled,
      actual_grams_scaled: m.actual_grams_scaled,
      percentage_bps: m.percentage_bps,
      balance_after_scaled: m.new_balance_scaled,
      mode: m.mode,
      status: m.reversed_at ? 'REVERSED' : 'COMPLETED',
      payment_method: null,
      notes: m.notes,
      created_at: m.created_at,
      conversion_id: null,
      customer_name: customerNameById.get(m.customer_id) || '',
    })),
  ].sort((a, b) => {
    if (a.transaction_date !== b.transaction_date) {
      return b.transaction_date.localeCompare(a.transaction_date);
    }
    return b.created_at.localeCompare(a.created_at);
  });

  const signedBalance = customerId ? await getGoldBalance(customerId, db) : pendingScaled - excessScaled;
  const span = eachDate(range.start, range.end);
  const useEveryDay = span.length <= 14;
  const sortedDays = Array.from(dailyMap.keys()).sort();
  const days = (useEveryDay ? span : sortedDays).map((day) => ({
    day,
    label: formatDisplayDate(day).split(' ').slice(0, 2).join(' '),
    shortLabel: day.slice(8),
    paise: dailyMap.get(day) || 0,
  }));

  return {
    range,
    scope: {
      customerId: customerId || null,
      customerName: scopedCustomer?.name || null,
    },
    outstanding: {
      unconvertedPaise: readStoredInteger(unconvertedOutstanding, 'Unconverted income'),
      balanceScaled: readStoredInteger(signedBalance, 'Gold balance'),
      pendingScaled,
      excessScaled,
    },
    transactions,
    customers: {
      total: scopedCustomers.length,
      owing,
      excess: excessCustomers,
      settled,
    },
    income: {
      totalPaise: incomeTotal,
      count: incomeRows.length,
      unconvertedPaise: incomeUnconverted,
      convertedPaise: incomeConverted,
      daily: days,
      monthly: Array.from(monthlyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, info]) => ({
          month,
          label: monthKey(month),
          paise: info.paise,
          count: info.count,
        })),
    },
    advance: {
      depositedPaise: deposited,
      consumedPaise: consumed,
      reversedPaise: reversed,
      outstandingPaise: outstandingAdvance,
    },
    gold: {
      pendingScaled,
      excessScaled,
      settled,
      convertedScaled,
      conversionCount: completedConversions.length,
    },
  };
}

export async function buildReportCsv(options = {}) {
  const report = await getReports(options);
  const lines = [
    'Section,Label,Value',
    `Range,Start,${report.range.start}`,
    `Range,End,${report.range.end}`,
    `Customers,Total,${report.customers.total}`,
    `Customers,Owing gold,${report.customers.owing}`,
    `Customers,Excess credit,${report.customers.excess}`,
    `Customers,Settled,${report.customers.settled}`,
    `Income,Total paise,${report.income.totalPaise}`,
    `Income,Payments,${report.income.count}`,
    `Income,Unconverted paise,${report.income.unconvertedPaise}`,
    `Income,Converted paise,${report.income.convertedPaise}`,
    `Advance,Deposits paise,${report.advance.depositedPaise}`,
    `Advance,Consumed paise,${report.advance.consumedPaise}`,
    `Advance,Outstanding paise,${report.advance.outstandingPaise}`,
    `Gold,Pending scaled,${report.gold.pendingScaled}`,
    `Gold,Excess scaled,${report.gold.excessScaled}`,
    `Gold,Converted scaled,${report.gold.convertedScaled}`,
  ];
  report.income.daily.forEach((day) => {
    lines.push(`Daily income,${day.day},${day.paise}`);
  });
  return lines.join('\n');
}

export async function shareReport(options = {}) {
  const csv = await buildReportCsv(options);
  const uri = await getFileStore().writeTextFile(`GoldLedger-Report-${options.today || todayISODate()}.csv`, csv);
  const Sharing = require('expo-sharing');
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'text/csv', dialogTitle: 'Share GoldLedger report' });
  }
  return uri;
}
