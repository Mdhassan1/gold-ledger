import { ConversionRow, getStore, GoldLedgerDbState, IncomeRow, withTransaction } from '../database/webStore';
import { AppError } from '../utils/errors';
import { createId } from '../utils/ids';
import { assertBusinessDate, nowIso } from '../utils/dateUtils';
import { cleanText, validateDirectPaymentInput } from '../utils/validation';
import {
  parsePositiveRupeesToPaise,
  previewConversion,
  toBigInt,
  toSafeNumber,
} from '../utils/goldCalculations';
import { assertActiveCustomer } from './customerService';
import { getAdvanceSummary } from './advanceService';
import { getGoldBalance, insertLedgerEntry } from './ledgerService';

const activeConversions = new Set<string>();

export interface ConvertGoldInput {
  customerId: string;
  incomeIds?: string[];
  includeAdvance?: boolean;
  advanceAmount?: string;
  ratePerGram: string;
  conversionDate: string;
  notes?: string;
  expectedPreviousScaled?: number | null;
  expectedIncomePaise?: number | null;
  expectedAvailablePaise?: number | null;
}

export async function convertGold(input: ConvertGoldInput): Promise<ConversionRow> {
  const customerId = input?.customerId;
  if (!customerId) throw new AppError('VALIDATION', 'Customer is required.');
  if (activeConversions.has(customerId)) {
    throw new AppError('CONVERSION_IN_PROGRESS', 'A conversion is already running for this customer.');
  }

  const ratePaise = parsePositiveRupeesToPaise(input.ratePerGram, 'Gold rate');
  const conversionDate = assertBusinessDate(input.conversionDate);
  const notes = cleanText(input.notes, { max: 500, label: 'Notes' }) || null;
  const incomeIds = Array.isArray(input.incomeIds) ? [...new Set(input.incomeIds)] : [];
  const includeAdvance = Boolean(input.includeAdvance);
  const requestedAdvance = includeAdvance
    ? parsePositiveRupeesToPaise(input.advanceAmount, 'Advance amount')
    : 0n;

  activeConversions.add(customerId);
  try {
    return await withTransaction(async (tx) => {
      await assertActiveCustomer(customerId, tx);
      const previousScaled = toBigInt(await getGoldBalance(customerId, tx), 'Previous balance');
      if (
        input.expectedPreviousScaled !== undefined &&
        input.expectedPreviousScaled !== null &&
        toBigInt(input.expectedPreviousScaled) !== previousScaled
      ) {
        throw new AppError('BALANCE_CHANGED', 'The gold balance changed. Review the conversion and try again.');
      }

      const rows = incomeIds.length
        ? tx.income_transactions.filter(
            (r) => r.customer_id === customerId && incomeIds.includes(r.id),
          )
        : [];

      if (rows.length !== incomeIds.length) {
        throw new AppError('INCOME_CHANGED', 'Some selected payments are no longer available.');
      }
      if (rows.some((row) => row.conversion_status !== 'UNCONVERTED')) {
        throw new AppError('ALREADY_CONVERTED', 'One of the selected payments was already converted.');
      }
      const incomePaise = rows.reduce((sum, row) => sum + BigInt(row.amount_paise), 0n);
      if (
        input.expectedIncomePaise !== undefined &&
        input.expectedIncomePaise !== null &&
        toBigInt(input.expectedIncomePaise) !== incomePaise
      ) {
        throw new AppError('INCOME_CHANGED', 'The unconverted income changed. Review the conversion and try again.');
      }

      const advance = await getAdvanceSummary(customerId, tx);
      const available = BigInt(advance.availablePaise);
      if (
        includeAdvance &&
        input.expectedAvailablePaise !== undefined &&
        input.expectedAvailablePaise !== null &&
        toBigInt(input.expectedAvailablePaise) !== available
      ) {
        throw new AppError('ADVANCE_CHANGED', 'The available advance changed. Review the amount and try again.');
      }
      if (includeAdvance && requestedAdvance > available) {
        throw new AppError('ADVANCE_EXCEEDED', 'That amount is higher than the available advance.');
      }

      const preview = previewConversion({
        previousScaled,
        incomePaise,
        advancePaise: includeAdvance ? requestedAdvance : 0n,
        ratePaisePerGram: ratePaise,
      });

      const conversionId = createId();
      const timestamp = nowIso();
      const conversion: ConversionRow = {
        id: conversionId,
        customer_id: customerId,
        previous_balance_scaled: toSafeNumber(preview.previousScaled),
        income_amount_paise: toSafeNumber(preview.incomePaise),
        advance_amount_paise: toSafeNumber(preview.advancePaise),
        total_amount_paise: toSafeNumber(preview.totalPaise),
        gold_rate_paise_per_gram: toSafeNumber(preview.ratePaisePerGram),
        converted_grams_scaled: toSafeNumber(preview.convertedScaled),
        new_balance_scaled: toSafeNumber(preview.newBalanceScaled),
        conversion_date: conversionDate,
        notes,
        created_at: timestamp,
        reversed_at: null,
      };
      tx.gold_conversions.push(conversion);

      for (const row of rows) {
        if (row.conversion_status !== 'UNCONVERTED') {
          throw new AppError('ALREADY_CONVERTED', 'One of the selected payments was already converted.');
        }
        row.conversion_status = 'CONVERTED';
        row.conversion_id = conversionId;
      }

      if (preview.advancePaise > 0n) {
        tx.advance_transactions.push({
          id: createId(),
          customer_id: customerId,
          transaction_type: 'CONSUMPTION',
          amount_paise: toSafeNumber(preview.advancePaise),
          transaction_date: conversionDate,
          conversion_id: conversionId,
          payment_method: null,
          notes: 'Used in gold conversion',
          created_at: timestamp,
        });
        const after = await getAdvanceSummary(customerId, tx);
        if (after.availablePaise < 0) {
          throw new AppError('ADVANCE_EXCEEDED', 'Advance balance cannot become negative.');
        }
      }

      await insertLedgerEntry({
        customerId,
        transactionType: 'CONVERSION',
        referenceId: conversionId,
        gramsDeltaScaled: -preview.convertedScaled,
        balanceAfterScaled: preview.newBalanceScaled,
        transactionDate: conversionDate,
        tx,
      });

      return conversion;
    });
  } finally {
    activeConversions.delete(customerId);
  }
}

export async function recordDirectPaymentAndConvert(input: {
  customerId: string;
  amount: string;
  ratePerGram: string;
  paymentDate: string;
  paymentMethod?: string;
  notes?: string;
  expectedPreviousScaled?: number | null;
}): Promise<{ income: IncomeRow; conversion: ConversionRow }> {
  const customerId = input?.customerId;
  if (!customerId) throw new AppError('VALIDATION', 'Customer is required.');
  if (activeConversions.has(customerId)) {
    throw new AppError('CONVERSION_IN_PROGRESS', 'A conversion is already running for this customer.');
  }

  const data = validateDirectPaymentInput(input);
  activeConversions.add(customerId);
  try {
    return await withTransaction(async (tx) => {
      await assertActiveCustomer(customerId, tx);
      const previousScaled = toBigInt(await getGoldBalance(customerId, tx), 'Previous balance');
      if (
        input.expectedPreviousScaled !== undefined &&
        input.expectedPreviousScaled !== null &&
        toBigInt(input.expectedPreviousScaled) !== previousScaled
      ) {
        throw new AppError('BALANCE_CHANGED', 'The gold balance changed. Review the conversion and try again.');
      }

      const preview = previewConversion({
        previousScaled,
        incomePaise: data.amountPaise,
        advancePaise: 0n,
        ratePaisePerGram: data.ratePaisePerGram,
      });

      const timestamp = nowIso();
      const conversionId = createId();
      const incomeId = createId();

      const income: IncomeRow = {
        id: incomeId,
        customer_id: customerId,
        amount_paise: toSafeNumber(data.amountPaise, 'Payment amount'),
        payment_date: data.paymentDate,
        payment_method: data.paymentMethod,
        notes: data.notes,
        conversion_status: 'CONVERTED',
        conversion_id: conversionId,
        created_at: timestamp,
      };
      tx.income_transactions.push(income);

      const conversion: ConversionRow = {
        id: conversionId,
        customer_id: customerId,
        previous_balance_scaled: toSafeNumber(preview.previousScaled),
        income_amount_paise: toSafeNumber(preview.incomePaise),
        advance_amount_paise: 0,
        total_amount_paise: toSafeNumber(preview.totalPaise),
        gold_rate_paise_per_gram: toSafeNumber(preview.ratePaisePerGram),
        converted_grams_scaled: toSafeNumber(preview.convertedScaled),
        new_balance_scaled: toSafeNumber(preview.newBalanceScaled),
        conversion_date: data.paymentDate,
        notes: data.notes,
        created_at: timestamp,
        reversed_at: null,
      };
      tx.gold_conversions.push(conversion);

      await insertLedgerEntry({
        customerId,
        transactionType: 'CONVERSION',
        referenceId: conversionId,
        gramsDeltaScaled: -preview.convertedScaled,
        balanceAfterScaled: preview.newBalanceScaled,
        transactionDate: data.paymentDate,
        tx,
      });

      return { income, conversion };
    });
  } finally {
    activeConversions.delete(customerId);
  }
}

export async function reverseConversion(conversionId: string): Promise<ConversionRow> {
  return withTransaction(async (tx) => {
    const conversion = tx.gold_conversions.find((c) => c.id === conversionId);
    if (!conversion) throw new AppError('NOT_FOUND', 'Conversion not found.');
    if (conversion.reversed_at) {
      throw new AppError('ALREADY_REVERSED', 'This conversion has already been reversed.');
    }
    const current = BigInt(await getGoldBalance(conversion.customer_id, tx));
    const restored = current + BigInt(conversion.converted_grams_scaled);
    const timestamp = nowIso();
    conversion.reversed_at = timestamp;

    await insertLedgerEntry({
      customerId: conversion.customer_id,
      transactionType: 'REVERSAL',
      referenceId: conversionId,
      gramsDeltaScaled: BigInt(conversion.converted_grams_scaled),
      balanceAfterScaled: restored,
      transactionDate: conversion.conversion_date,
      tx,
    });

    if (Number(conversion.advance_amount_paise) > 0) {
      tx.advance_transactions.push({
        id: createId(),
        customer_id: conversion.customer_id,
        transaction_type: 'REVERSAL',
        amount_paise: conversion.advance_amount_paise,
        transaction_date: conversion.conversion_date,
        conversion_id: conversionId,
        payment_method: null,
        notes: 'Advance restored by conversion reversal',
        created_at: timestamp,
      });
    }

    for (const row of tx.income_transactions) {
      if (row.conversion_id === conversionId) {
        row.conversion_status = 'UNCONVERTED';
        row.conversion_id = null;
      }
    }

    return { ...conversion };
  });
}

export async function getConversion(conversionId: string, tx?: GoldLedgerDbState): Promise<ConversionRow> {
  const db = getStore(tx);
  const row = db.gold_conversions.find((c) => c.id === conversionId);
  if (!row) throw new AppError('NOT_FOUND', 'Conversion not found.');
  return row;
}
