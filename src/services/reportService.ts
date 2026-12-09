import { getStore } from '../database/webStore';
import { AppError } from '../utils/errors';
import { eachDate, formatDisplayDate, monthKey, periodRange, resolveDateRange, todayISODate } from '../utils/dateUtils';
import { readStoredInteger } from '../utils/goldCalculations';
import { getGoldBalance, TimelineItem } from './ledgerService';
import { downloadFile } from './fileStore';

export interface HomeSummary {
  totalCustomers: number;
  pendingScaled: number;
  excessScaled: number;
  netScaled: number;
  todayIncomePaise: number;
}

export async function getHomeSummary(today = todayISODate()): Promise<HomeSummary> {
  const db = getStore();
  const activeCustomers = db.customers.filter((c) => c.is_archived === 0);
  let pending = 0;
  let excess = 0;
  for (const customer of activeCustomers) {
    const balance = await getGoldBalance(customer.id, db);
    if (balance > 0) pending += balance;
    if (balance < 0) excess += -balance;
  }
  const todayIncomePaise = db.income_transactions
    .filter((i) => i.payment_date === today)
    .reduce((sum, i) => sum + Number(i.amount_paise), 0);

  return {
    totalCustomers: activeCustomers.length,
    pendingScaled: pending,
    excessScaled: excess,
    netScaled: pending - excess,
    todayIncomePaise,
  };
}

export interface ReportOptions {
  preset?: string;
  start?: string;
  end?: string;
  today?: string;
  period?: 'day' | 'week' | 'month';
  anchor?: string;
  customerId?: string | null;
}

export async function getReports({
  preset = 'today',
  start,
  end,
  today = todayISODate(),
  period,
  anchor,
  customerId = null,
}: ReportOptions = {}) {
  const range = period
    ? periodRange(period, anchor || today)
    : (resolveDateRange as (
        p: string,
        opts: { today?: string; start?: string; end?: string },
      ) => ReturnType<typeof periodRange>)(preset, { today, start, end });
  const db = getStore();
  const scopedCustomer = customerId
    ? db.customers.find((c) => c.id === customerId) || null
    : null;
  if (customerId && !scopedCustomer) throw new AppError('NOT_FOUND', 'Customer not found.');

  const scopedCustomers = db.customers.filter(
    (c) => (c.is_archived === 0 || (customerId && c.id === customerId)) && (!customerId || c.id === customerId),
  );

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

  const inRange = (d: string) => d >= range.start && d <= range.end;
  const matchCustomer = (cid: string) => !customerId || cid === customerId;

  const incomeRows = db.income_transactions.filter((i) => inRange(i.payment_date) && matchCustomer(i.customer_id));
  const incomeTotal = incomeRows.reduce((s, r) => s + Number(r.amount_paise), 0);
  const incomeUnconverted = incomeRows
    .filter((r) => r.conversion_status === 'UNCONVERTED')
    .reduce((s, r) => s + Number(r.amount_paise), 0);
  const incomeConverted = incomeRows
    .filter((r) => r.conversion_status === 'CONVERTED')
    .reduce((s, r) => s + Number(r.amount_paise), 0);

  const dailyMap = new Map<string, number>();
  const monthlyMap = new Map<string, { paise: number; count: number }>();
  for (const row of incomeRows) {
    dailyMap.set(row.payment_date, (dailyMap.get(row.payment_date) || 0) + Number(row.amount_paise));
    const m = row.payment_date.slice(0, 7);
    const cur = monthlyMap.get(m) || { paise: 0, count: 0 };
    cur.paise += Number(row.amount_paise);
    cur.count += 1;
    monthlyMap.set(m, cur);
  }

  const advPeriodRows = db.advance_transactions.filter((a) => inRange(a.transaction_date) && matchCustomer(a.customer_id));
  const deposited = advPeriodRows.filter((a) => a.transaction_type === 'DEPOSIT').reduce((s, a) => s + Number(a.amount_paise), 0);
  const consumed = advPeriodRows.filter((a) => a.transaction_type === 'CONSUMPTION').reduce((s, a) => s + Number(a.amount_paise), 0);
  const reversed = advPeriodRows.filter((a) => a.transaction_type === 'REVERSAL').reduce((s, a) => s + Number(a.amount_paise), 0);

  const activeCustomerSet = new Set(scopedCustomers.map((c) => c.id));
  const outstandingAdvance = db.advance_transactions
    .filter((a) => activeCustomerSet.has(a.customer_id))
    .reduce((s, a) => {
      if (a.transaction_type === 'DEPOSIT' || a.transaction_type === 'REVERSAL') return s + Number(a.amount_paise);
      if (a.transaction_type === 'CONSUMPTION') return s - Number(a.amount_paise);
      return s;
    }, 0);

  const unconvertedOutstanding = db.income_transactions
    .filter((i) => i.conversion_status === 'UNCONVERTED' && matchCustomer(i.customer_id))
    .reduce((s, i) => s + Number(i.amount_paise), 0);

  const goldRows = db.gold_conversions.filter(
    (g) => !g.reversed_at && inRange(g.conversion_date) && matchCustomer(g.customer_id),
  );
  const convertedScaled = goldRows.reduce((s, g) => s + Number(g.converted_grams_scaled), 0);

  const customerNameById = new Map(db.customers.map((c) => [c.id, c.name]));

  const transactions: TimelineItem[] = [
    ...incomeRows.map((i) => ({
      id: i.id,
      kind: 'INCOME' as const,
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
      kind: 'ADVANCE' as const,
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
    ...db.gold_conversions
      .filter((g) => inRange(g.conversion_date) && matchCustomer(g.customer_id))
      .map((g) => ({
        id: g.id,
        kind: 'CONVERSION' as const,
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
    ...db.gold_movements
      .filter((m) => inRange(m.transaction_date) && matchCustomer(m.customer_id))
      .map((m) => ({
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
      conversionCount: goldRows.length,
    },
  };
}

export async function buildReportCsv(options: ReportOptions = {}): Promise<string> {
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

export async function shareReport(options: ReportOptions = {}): Promise<void> {
  const csv = await buildReportCsv(options);
  downloadFile(`GoldLedger-Report-${options.today || todayISODate()}.csv`, csv, 'text/csv;charset=utf-8');
}
