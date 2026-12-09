import { getDatabase } from '../database/connection';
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

const activeConversions = new Set();

export async function convertGold(input) {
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

  const db = getDatabase();
  activeConversions.add(customerId);
  try {
    return await db.withTransaction(async (tx) => {
      await assertActiveCustomer(customerId, tx);
      const previousScaled = toBigInt(await getGoldBalance(customerId, tx), 'Previous balance');
      if (
        input.expectedPreviousScaled !== undefined &&
        input.expectedPreviousScaled !== null &&
        toBigInt(input.expectedPreviousScaled) !== previousScaled
      ) {
        throw new AppError('BALANCE_CHANGED', 'The gold balance changed. Review the conversion and try again.');
      }

      let rows = [];
      if (incomeIds.length) {
        const placeholders = incomeIds.map(() => '?').join(', ');
        rows = await tx.all(
          `SELECT * FROM income_transactions WHERE customer_id = ? AND id IN (${placeholders})`,
          [customerId, ...incomeIds],
        );
      }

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
      await tx.run(
        `INSERT INTO gold_conversions (
          id, customer_id, previous_balance_scaled, income_amount_paise, advance_amount_paise,
          total_amount_paise, gold_rate_paise_per_gram, converted_grams_scaled,
          new_balance_scaled, conversion_date, notes, created_at, reversed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          conversionId,
          customerId,
          toSafeNumber(preview.previousScaled),
          toSafeNumber(preview.incomePaise),
          toSafeNumber(preview.advancePaise),
          toSafeNumber(preview.totalPaise),
          toSafeNumber(preview.ratePaisePerGram),
          toSafeNumber(preview.convertedScaled),
          toSafeNumber(preview.newBalanceScaled),
          conversionDate,
          notes,
          timestamp,
        ],
      );

      for (const row of rows) {
        const updateRes = await tx.run(
          `UPDATE income_transactions
           SET conversion_status = 'CONVERTED', conversion_id = ?
           WHERE id = ? AND customer_id = ? AND conversion_status = 'UNCONVERTED'`,
          [conversionId, row.id, customerId],
        );
        if (!updateRes.changes) {
          throw new AppError('ALREADY_CONVERTED', 'One of the selected payments was already converted.');
        }
      }

      if (input.failAfter === 'mark_income') {
        throw new Error('TEST_ROLLBACK');
      }

      if (preview.advancePaise > 0n) {
        await tx.run(
          `INSERT INTO advance_transactions (
            id, customer_id, transaction_type, amount_paise, transaction_date, conversion_id, payment_method, notes, created_at
          ) VALUES (?, ?, 'CONSUMPTION', ?, ?, ?, NULL, 'Used in gold conversion', ?)`,
          [createId(), customerId, toSafeNumber(preview.advancePaise), conversionDate, conversionId, timestamp],
        );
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

      return tx.get('SELECT * FROM gold_conversions WHERE id = ?', [conversionId]);
    });
  } finally {
    activeConversions.delete(customerId);
  }
}

export async function recordDirectPaymentAndConvert(input) {
  const customerId = input?.customerId;
  if (!customerId) throw new AppError('VALIDATION', 'Customer is required.');
  if (activeConversions.has(customerId)) {
    throw new AppError('CONVERSION_IN_PROGRESS', 'A conversion is already running for this customer.');
  }

  const data = validateDirectPaymentInput(input);
  const db = getDatabase();
  activeConversions.add(customerId);
  try {
    return await db.withTransaction(async (tx) => {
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

      await tx.run(
        `INSERT INTO gold_conversions (
          id, customer_id, previous_balance_scaled, income_amount_paise, advance_amount_paise,
          total_amount_paise, gold_rate_paise_per_gram, converted_grams_scaled,
          new_balance_scaled, conversion_date, notes, created_at, reversed_at
        ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          conversionId,
          customerId,
          toSafeNumber(preview.previousScaled),
          toSafeNumber(preview.incomePaise),
          toSafeNumber(preview.totalPaise),
          toSafeNumber(preview.ratePaisePerGram),
          toSafeNumber(preview.convertedScaled),
          toSafeNumber(preview.newBalanceScaled),
          data.paymentDate,
          data.notes,
          timestamp,
        ],
      );

      await tx.run(
        `INSERT INTO income_transactions (
          id, customer_id, amount_paise, payment_date, payment_method, notes, conversion_status, conversion_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'CONVERTED', ?, ?)`,
        [
          incomeId,
          customerId,
          toSafeNumber(data.amountPaise, 'Payment amount'),
          data.paymentDate,
          data.paymentMethod,
          data.notes,
          conversionId,
          timestamp,
        ],
      );

      await insertLedgerEntry({
        customerId,
        transactionType: 'CONVERSION',
        referenceId: conversionId,
        gramsDeltaScaled: -preview.convertedScaled,
        balanceAfterScaled: preview.newBalanceScaled,
        transactionDate: data.paymentDate,
        tx,
      });

      const income = await tx.get('SELECT * FROM income_transactions WHERE id = ?', [incomeId]);
      const conversion = await tx.get('SELECT * FROM gold_conversions WHERE id = ?', [conversionId]);
      return { income, conversion };
    });
  } finally {
    activeConversions.delete(customerId);
  }
}

export async function reverseConversion(conversionId) {
  const db = getDatabase();
  return db.withTransaction(async (tx) => {
    const conversion = await tx.get('SELECT * FROM gold_conversions WHERE id = ?', [conversionId]);
    if (!conversion) throw new AppError('NOT_FOUND', 'Conversion not found.');
    if (conversion.reversed_at) {
      throw new AppError('ALREADY_REVERSED', 'This conversion has already been reversed.');
    }

    const current = BigInt(await getGoldBalance(conversion.customer_id, tx));
    const restored = current + BigInt(conversion.converted_grams_scaled);
    const timestamp = nowIso();

    await tx.run('UPDATE gold_conversions SET reversed_at = ? WHERE id = ?', [timestamp, conversionId]);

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
      await tx.run(
        `INSERT INTO advance_transactions (
          id, customer_id, transaction_type, amount_paise, transaction_date, conversion_id, payment_method, notes, created_at
        ) VALUES (?, ?, 'REVERSAL', ?, ?, ?, NULL, 'Advance restored by conversion reversal', ?)`,
        [createId(), conversion.customer_id, conversion.advance_amount_paise, conversion.conversion_date, conversionId, timestamp],
      );
    }

    await tx.run(
      `UPDATE income_transactions
       SET conversion_status = 'UNCONVERTED', conversion_id = NULL
       WHERE conversion_id = ?`,
      [conversionId],
    );

    return tx.get('SELECT * FROM gold_conversions WHERE id = ?', [conversionId]);
  });
}

export async function getConversion(conversionId, tx = null) {
  const db = tx || getDatabase();
  const row = await db.get('SELECT * FROM gold_conversions WHERE id = ?', [conversionId]);
  if (!row) throw new AppError('NOT_FOUND', 'Conversion not found.');
  return row;
}
