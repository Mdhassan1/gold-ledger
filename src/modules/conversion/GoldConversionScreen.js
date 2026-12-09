import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { CustomInput } from '../../components/CustomInput';
import { DateSelector } from '../../components/DateSelector';
import { FilterChips } from '../../components/FilterChips';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ConfirmationDialog } from '../../components/ConfirmationDialog';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { getCustomer } from '../../services/customerService';
import { listUnconvertedIncome } from '../../services/incomeService';
import { getAdvanceSummary } from '../../services/advanceService';
import { getGoldBalance } from '../../services/ledgerService';
import { convertGold, recordDirectPaymentAndConvert } from '../../services/conversionService';
import { addGoldGiven, addGoldReturned } from '../../services/goldMovementService';
import {
  balancePresentation,
  formatGrams,
  formatINR,
  formatPercentage,
  parseGramsToScaled,
  parsePercentageToBps,
  parsePositiveRupeesToPaise,
  previewConversion,
  previewGoldGiven,
  previewGoldReturned,
} from '../../utils/goldCalculations';
import { PAYMENT_METHODS, paymentMethodLabel } from '../../utils/constants';
import { formatDisplayDate, todayISODate } from '../../utils/dateUtils';
import { isAppError, userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';

function PreviewRow({ label, value, highlightColor, bold = false }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
      <Text style={{ color: theme.colors.textMuted, fontSize: 14, fontWeight: bold ? '700' : '500' }}>
        {label}
      </Text>
      <Text
        style={{
          color: highlightColor || theme.colors.text,
          fontSize: 14,
          fontWeight: bold ? '800' : '700',
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
    </View>
  );
}

export function GoldConversionScreen({ route, navigation }) {
  const customerId = route?.params?.customerId;
  const { theme } = useTheme();
  const { data, loading, error, reload } = useScreenData(async () => {
    if (!customerId) return null;
    const [customer, balance, income, advance] = await Promise.all([
      getCustomer(customerId),
      getGoldBalance(customerId),
      listUnconvertedIncome(customerId),
      getAdvanceSummary(customerId),
    ]);
    return { customer, balance, income, advance };
  }, [customerId]);

  const [mode, setMode] = useState('GRAM_ONLY');
  const [gramAction, setGramAction] = useState('ADD_GOLD');
  const [moneyAction, setMoneyAction] = useState('RECEIVE_PAYMENT');

  // Shared Add Gold state (Mode A & Mode B)
  const [addGoldDate, setAddGoldDate] = useState(todayISODate());
  const [actualGrams, setActualGrams] = useState('');
  const [percentage, setPercentage] = useState('70');
  const [addGoldNotes, setAddGoldNotes] = useState('');

  // Mode A: Receive Gold state
  const [returnDate, setReturnDate] = useState(todayISODate());
  const [returnedGrams, setReturnedGrams] = useState('');
  const [returnNotes, setReturnNotes] = useState('');

  // Mode B: Direct Receive Payment + Convert state
  const [paymentDate, setPaymentDate] = useState(todayISODate());
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentRate, setPaymentRate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Mode B: Existing Unconverted Income + Advance Conversion state
  const [selected, setSelected] = useState([]);
  const [rate, setRate] = useState('');
  const [includeAdvance, setIncludeAdvance] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [conversionDate, setConversionDate] = useState(todayISODate());
  const [notes, setNotes] = useState('');

  const [formError, setFormError] = useState('');
  const [successBanner, setSuccessBanner] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    if (data?.income) setSelected(data.income.map((row) => row.id));
  }, [data]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setFormError('');
    setSuccessBanner('');
    setConfirming(false);
  };

  // Live Preview: Add Gold (percentage-based)
  const addGoldPreview = useMemo(() => {
    if (!data || !actualGrams.trim() || !percentage.trim()) return { error: '', value: null };
    try {
      const actualScaled = parseGramsToScaled(actualGrams, {
        allowNegative: false,
        allowZero: false,
        label: 'Actual gold grams',
      });
      const pctBps = parsePercentageToBps(percentage, 'Agreed percentage');
      return {
        error: '',
        value: previewGoldGiven({
          previousScaled: data.balance,
          actualGramsScaled: actualScaled,
          percentageBps: pctBps,
        }),
      };
    } catch (err) {
      return { error: userMessage(err), value: null };
    }
  }, [actualGrams, data, percentage]);

  // Live Preview: Mode A Receive Gold
  const returnGoldPreview = useMemo(() => {
    if (!data || !returnedGrams.trim()) return { error: '', value: null };
    try {
      const retScaled = parseGramsToScaled(returnedGrams, {
        allowNegative: false,
        allowZero: false,
        label: 'Gold grams received',
      });
      return {
        error: '',
        value: previewGoldReturned({
          previousScaled: data.balance,
          returnedGramsScaled: retScaled,
        }),
      };
    } catch (err) {
      return { error: userMessage(err), value: null };
    }
  }, [data, returnedGrams]);

  // Live Preview: Mode B Direct Payment
  const directPaymentPreview = useMemo(() => {
    if (!data || !paymentAmount.trim() || !paymentRate.trim()) return { error: '', value: null };
    try {
      const amountPaise = parsePositiveRupeesToPaise(paymentAmount, 'Payment amount');
      const ratePaise = parsePositiveRupeesToPaise(paymentRate, 'Gold rate');
      return {
        error: '',
        value: previewConversion({
          previousScaled: data.balance,
          incomePaise: amountPaise,
          advancePaise: 0n,
          ratePaisePerGram: ratePaise,
        }),
      };
    } catch (err) {
      return { error: userMessage(err), value: null };
    }
  }, [data, paymentAmount, paymentRate]);

  // Live Preview: Mode B Existing Unconverted Income + Advance
  const incomePaise = useMemo(() => {
    if (!data) return 0n;
    return data.income
      .filter((row) => selected.includes(row.id))
      .reduce((sum, row) => sum + BigInt(row.amount_paise), 0n);
  }, [data, selected]);

  const existingConversionPreview = useMemo(() => {
    if (!data || !rate.trim()) return { error: '', value: null };
    try {
      const ratePaise = parsePositiveRupeesToPaise(rate, 'Gold rate');
      if (includeAdvance && !String(advanceAmount).trim()) {
        return { error: 'Enter how much advance to use.', value: null };
      }
      const advancePaise = includeAdvance ? parsePositiveRupeesToPaise(advanceAmount, 'Advance amount') : 0n;
      if (includeAdvance && advancePaise > BigInt(data.advance.availablePaise)) {
        return { error: 'That amount is higher than the available advance.', value: null };
      }
      if (incomePaise + advancePaise <= 0n) {
        return { error: 'Select income or enter an advance amount.', value: null };
      }
      return {
        error: '',
        value: previewConversion({
          previousScaled: data.balance,
          incomePaise,
          advancePaise,
          ratePaisePerGram: ratePaise,
        }),
      };
    } catch (previewError) {
      return { error: userMessage(previewError), value: null };
    }
  }, [advanceAmount, data, includeAdvance, incomePaise, rate]);

  const toggleIncome = (id) => {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const isAddGoldActive =
    (mode === 'GRAM_ONLY' && gramAction === 'ADD_GOLD') ||
    (mode === 'MONEY_TO_GRAM' && moneyAction === 'ADD_GOLD');
  const isReceiveGoldActive = mode === 'GRAM_ONLY' && gramAction === 'RECEIVE_GOLD';
  const isReceivePaymentActive = mode === 'MONEY_TO_GRAM' && moneyAction === 'RECEIVE_PAYMENT';
  const isConvertExistingActive = mode === 'MONEY_TO_GRAM' && moneyAction === 'CONVERT_EXISTING';

  const canSubmit = isAddGoldActive
    ? Boolean(addGoldPreview.value)
    : isReceiveGoldActive
      ? Boolean(returnGoldPreview.value)
      : isReceivePaymentActive
        ? Boolean(directPaymentPreview.value)
        : Boolean(existingConversionPreview.value);

  const footerLabel = isAddGoldActive
    ? 'Add Gold'
    : isReceiveGoldActive
      ? 'Confirm'
      : isReceivePaymentActive
        ? 'Confirm Payment'
        : 'Complete Transaction';

  const handleConfirm = async () => {
    if (!customerId || !data || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setFormError('');
    setSuccessBanner('');
    try {
      if (isAddGoldActive) {
        const created = await addGoldGiven({
          customerId,
          mode,
          actualGrams,
          percentage,
          transactionDate: addGoldDate,
          notes: addGoldNotes,
          expectedPreviousScaled: data.balance,
        });
        setConfirming(false);
        setActualGrams('');
        setAddGoldNotes('');
        setSuccessBanner(
          `Added ${formatGrams(created.credited_grams_scaled)} (${formatPercentage(created.percentage_bps || 7000)} of ${formatGrams(created.actual_grams_scaled || 0)}). Balance is now ${formatGrams(created.new_balance_scaled)}.`,
        );
        reload();
      } else if (isReceiveGoldActive) {
        const created = await addGoldReturned({
          customerId,
          returnedGrams,
          transactionDate: returnDate,
          notes: returnNotes,
          expectedPreviousScaled: data.balance,
        });
        setConfirming(false);
        setReturnedGrams('');
        setReturnNotes('');
        setSuccessBanner(
          `Received ${formatGrams(created.credited_grams_scaled)} gold. Remaining balance is ${formatGrams(created.new_balance_scaled)}.`,
        );
        reload();
      } else if (isReceivePaymentActive) {
        const result = await recordDirectPaymentAndConvert({
          customerId,
          amount: paymentAmount,
          ratePerGram: paymentRate,
          paymentDate,
          paymentMethod,
          notes: paymentNotes,
          expectedPreviousScaled: data.balance,
        });
        setConfirming(false);
        setPaymentAmount('');
        setPaymentRate('');
        setPaymentNotes('');
        setSuccessBanner(
          `Recorded ${formatINR(result.conversion.total_amount_paise)} at ${formatINR(result.conversion.gold_rate_paise_per_gram)}/g (${formatGrams(result.conversion.converted_grams_scaled)} settled). Remaining balance is ${formatGrams(result.conversion.new_balance_scaled)}.`,
        );
        reload();
      } else if (isConvertExistingActive && existingConversionPreview.value) {
        const result = await convertGold({
          customerId,
          incomeIds: selected,
          includeAdvance,
          advanceAmount: includeAdvance ? advanceAmount : '0',
          ratePerGram: rate,
          conversionDate,
          notes,
          expectedPreviousScaled: data.balance,
          expectedIncomePaise: Number(incomePaise),
          expectedAvailablePaise: data.advance.availablePaise,
        });
        setConfirming(false);
        navigation.replace('ConversionSuccess', { customerId, conversionId: result.id });
      }
    } catch (saveError) {
      setConfirming(false);
      setFormError(isAppError(saveError) ? saveError.message : userMessage(saveError));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!customerId) return <ErrorState message="This customer could not be opened." />;
  if (loading && !data) return <LoadingState label="Preparing transaction" />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  const currentPresentation = balancePresentation(data.balance);
  const balanceColor =
    currentPresentation.tone === 'settled'
      ? theme.colors.success
      : currentPresentation.tone === 'excess'
        ? theme.colors.info
        : theme.colors.accent;

  return (
    <Screen
      title="Customer Transaction"
      onBack={() => navigation.goBack()}
      footer={
        <PrimaryButton
          label={footerLabel}
          onPress={() => {
            setFormError('');
            setConfirming(true);
          }}
          disabled={!canSubmit || saving}
          loading={saving && !confirming}
        />
      }
    >
      <View
        style={{
          padding: 16,
          borderRadius: 18,
          backgroundColor: theme.colors.surface,
          borderWidth: 1.5,
          borderColor: theme.colors.accent,
          gap: 6,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: theme.colors.text }}>
            {data.customer.name}
          </Text>
          <View
            style={{
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderRadius: 8,
              backgroundColor: theme.colors.surfaceSecondary,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', textTransform: 'uppercase', color: balanceColor }}>
              {currentPresentation.shortLabel}
            </Text>
          </View>
        </View>
        <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.6, color: theme.colors.textMuted }}>
          CURRENT OUTSTANDING BALANCE
        </Text>
        <Text style={{ fontSize: 28, fontWeight: '800', color: balanceColor, fontVariant: ['tabular-nums'] }}>
          {formatGrams(data.balance)}
        </Text>
      </View>

      {/* Mode Switcher: Mode A (Gram Only) vs Mode B (Money to Gram) */}
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          padding: 5,
          borderRadius: 16,
          backgroundColor: theme.colors.surfaceSecondary,
          borderWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        {[
          { id: 'GRAM_ONLY', label: 'Gram Only', sub: 'Pure gram ledger', icon: 'disc-outline' },
          { id: 'MONEY_TO_GRAM', label: 'Money to Gram', sub: 'Rate per payment', icon: 'cash-outline' },
        ].map(({ id, label, sub, icon }) => {
          const active = mode === id;
          return (
            <Pressable
              key={id}
              onPress={() => switchMode(id)}
              style={{
                flex: 1,
                paddingVertical: 10,
                paddingHorizontal: 10,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: active ? theme.colors.accent : 'transparent',
                backgroundColor: active ? theme.colors.surface : 'transparent',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Ionicons
                name={icon}
                size={18}
                color={active ? theme.colors.accent : theme.colors.textMuted}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  numberOfLines={1}
                  style={{ fontSize: 13, fontWeight: '800', color: active ? theme.colors.text : theme.colors.textMuted }}
                >
                  {label}
                </Text>
                <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.textMuted }}>
                  {sub}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {successBanner ? (
        <View
          style={{
            padding: 12,
            borderRadius: 14,
            backgroundColor: theme.colors.surface,
            borderWidth: 1,
            borderColor: theme.colors.success,
          }}
        >
          <Text style={{ color: theme.colors.success, fontSize: 14, fontWeight: '700', lineHeight: 20 }}>
            {successBanner}
          </Text>
        </View>
      ) : null}

      {mode === 'GRAM_ONLY' ? (
        <FilterChips
          options={[
            { id: 'ADD_GOLD', label: 'Add Gold' },
            { id: 'RECEIVE_GOLD', label: 'Receive Gold' },
          ]}
          value={gramAction}
          onChange={(val) => {
            setGramAction(val);
            setFormError('');
          }}
        />
      ) : (
        <FilterChips
          options={[
            { id: 'RECEIVE_PAYMENT', label: 'Receive Payment' },
            { id: 'ADD_GOLD', label: 'Add Gold' },
            { id: 'CONVERT_EXISTING', label: `Convert Saved (${data.income.length})` },
          ]}
          value={moneyAction}
          onChange={(val) => {
            setMoneyAction(val);
            setFormError('');
          }}
        />
      )}

      {/* FORM 1: ADD GOLD (Shared for Mode A and Mode B) */}
      {isAddGoldActive ? (
        <View style={{ gap: 14 }}>
          <View
            style={{
              padding: 16,
              borderRadius: 16,
              backgroundColor: theme.colors.surface,
              borderWidth: 1,
              borderColor: theme.colors.border,
              gap: 8,
            }}
          >
            <PreviewRow label="Current balance" value={formatGrams(data.balance)} />
            <PreviewRow
              label="Actual Gold"
              value={addGoldPreview.value ? formatGrams(addGoldPreview.value.actualScaled) : '—'}
            />
            <PreviewRow
              label="Agreed Percentage"
              value={
                addGoldPreview.value
                  ? formatPercentage(addGoldPreview.value.percentageBps)
                  : percentage.trim()
                    ? `${percentage}%`
                    : '—'
              }
            />
            <PreviewRow
              label="Credited Gold"
              value={addGoldPreview.value ? `+${formatGrams(addGoldPreview.value.creditedScaled)}` : '—'}
              highlightColor={theme.colors.accent}
              bold
            />
            <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 2 }} />
            <PreviewRow
              label="New Outstanding Balance"
              value={addGoldPreview.value ? formatGrams(addGoldPreview.value.newBalanceScaled) : '—'}
              bold
            />
            <Text style={{ fontSize: 13, fontWeight: '700', color: addGoldPreview.error ? theme.colors.danger : theme.colors.textMuted }}>
              {addGoldPreview.error ||
                (addGoldPreview.value
                  ? addGoldPreview.value.presentation.sentence
                  : 'Enter actual gold grams and agreed percentage to calculate credited grams.')}
            </Text>
          </View>

          <DateSelector label="Transaction date" value={addGoldDate} onChange={setAddGoldDate} />
          <CustomInput
            label="Actual gold grams (g)"
            value={actualGrams}
            onChangeText={setActualGrams}
            inputMode="decimal"
            placeholder="100"
            helper="Total physical gold given before percentage deduction."
          />
          <CustomInput
            label="Agreed percentage (%)"
            value={percentage}
            onChangeText={setPercentage}
            inputMode="decimal"
            placeholder="70"
            helper="Default 70%. Credited grams = Actual Gold × Percentage / 100."
          />
          <CustomInput label="Notes" value={addGoldNotes} onChangeText={setAddGoldNotes} placeholder="Optional" multiline />
        </View>
      ) : null}

      {/* FORM 2: MODE A RECEIVE GOLD */}
      {isReceiveGoldActive ? (
        <View style={{ gap: 14 }}>
          <View
            style={{
              padding: 16,
              borderRadius: 16,
              backgroundColor: theme.colors.surface,
              borderWidth: 1,
              borderColor: theme.colors.border,
              gap: 8,
            }}
          >
            <PreviewRow label="Current outstanding balance" value={formatGrams(data.balance)} />
            <PreviewRow
              label="Gold returned"
              value={returnGoldPreview.value ? `-${formatGrams(returnGoldPreview.value.returnedScaled)}` : '—'}
              highlightColor={theme.colors.success}
              bold
            />
            <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 2 }} />
            <PreviewRow
              label="Remaining balance"
              value={returnGoldPreview.value ? formatGrams(returnGoldPreview.value.newBalanceScaled) : '—'}
              bold
            />
            <Text style={{ fontSize: 13, fontWeight: '700', color: returnGoldPreview.error ? theme.colors.danger : theme.colors.textMuted }}>
              {returnGoldPreview.error ||
                (returnGoldPreview.value
                  ? returnGoldPreview.value.presentation.sentence
                  : 'Enter the gold grams received to calculate the remaining balance.')}
            </Text>
          </View>

          <DateSelector label="Transaction date" value={returnDate} onChange={setReturnDate} />
          <CustomInput
            label="Gold grams received (g)"
            value={returnedGrams}
            onChangeText={setReturnedGrams}
            inputMode="decimal"
            placeholder="50"
            helper="Deducted directly from the customer's gram balance."
          />
          <CustomInput label="Notes" value={returnNotes} onChangeText={setReturnNotes} placeholder="Optional" multiline />
        </View>
      ) : null}

      {/* FORM 3: MODE B RECEIVE PAYMENT (DIRECT MONEY TO GRAM) */}
      {isReceivePaymentActive ? (
        <View style={{ gap: 14 }}>
          <View
            style={{
              padding: 16,
              borderRadius: 16,
              backgroundColor: theme.colors.surface,
              borderWidth: 1,
              borderColor: theme.colors.border,
              gap: 8,
            }}
          >
            <PreviewRow label="Current outstanding balance" value={formatGrams(data.balance)} />
            <PreviewRow
              label="Payment Amount"
              value={directPaymentPreview.value ? formatINR(directPaymentPreview.value.incomePaise) : '—'}
            />
            <PreviewRow
              label="Gold Rate"
              value={directPaymentPreview.value ? `${formatINR(directPaymentPreview.value.ratePaisePerGram)} / g` : '—'}
            />
            <PreviewRow
              label="Converted Gold"
              value={directPaymentPreview.value ? `-${formatGrams(directPaymentPreview.value.convertedScaled)}` : '—'}
              highlightColor={theme.colors.success}
              bold
            />
            <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: 2 }} />
            <PreviewRow
              label="Remaining gram balance"
              value={directPaymentPreview.value ? formatGrams(directPaymentPreview.value.newBalanceScaled) : '—'}
              bold
            />
            <Text style={{ fontSize: 13, fontWeight: '700', color: directPaymentPreview.error ? theme.colors.danger : theme.colors.textMuted }}>
              {directPaymentPreview.error ||
                (directPaymentPreview.value
                  ? directPaymentPreview.value.presentation.sentence
                  : 'Enter payment amount and this payment’s gold rate to preview converted grams.')}
            </Text>
          </View>

          <DateSelector label="Transaction date" value={paymentDate} onChange={setPaymentDate} />
          <CustomInput
            label="Payment amount (₹)"
            value={paymentAmount}
            onChangeText={setPaymentAmount}
            inputMode="decimal"
            placeholder="10000"
          />
          <CustomInput
            label="Gold conversion rate per gram (₹)"
            value={paymentRate}
            onChangeText={setPaymentRate}
            inputMode="decimal"
            placeholder="5000"
            helper="Stored permanently with this payment. Never recalculates earlier payments."
          />
          <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: 13 }}>Payment method</Text>
          <FilterChips options={PAYMENT_METHODS} value={paymentMethod} onChange={setPaymentMethod} />
          <CustomInput label="Notes" value={paymentNotes} onChangeText={setPaymentNotes} placeholder="Optional" multiline />
        </View>
      ) : null}

      {/* FORM 4: MODE B CONVERT SAVED UNCONVERTED INCOME + ADVANCE */}
      {isConvertExistingActive ? (
        <View style={{ gap: 14 }}>
          <View
            style={{
              padding: 16,
              borderRadius: 16,
              backgroundColor: theme.colors.surface,
              borderWidth: 1,
              borderColor: theme.colors.border,
              gap: 10,
            }}
          >
            <PreviewRow label="Previous balance" value={formatGrams(data.balance)} />
            <PreviewRow label="Unconverted income" value={formatINR(incomePaise)} />
            <PreviewRow
              label="Advance included"
              value={formatINR(existingConversionPreview.value ? existingConversionPreview.value.advancePaise : 0n)}
            />
            <PreviewRow
              label="Total conversion amount"
              value={existingConversionPreview.value ? formatINR(existingConversionPreview.value.totalPaise) : '—'}
            />
            <PreviewRow label="Current gold rate" value={rate.trim() ? `₹${rate} / g` : '—'} />
            <PreviewRow
              label="Converted gold grams"
              value={existingConversionPreview.value ? formatGrams(existingConversionPreview.value.convertedScaled) : '—'}
            />
            <PreviewRow
              label="New pending gold balance"
              value={existingConversionPreview.value ? formatGrams(existingConversionPreview.value.newBalanceScaled) : '—'}
              bold
            />
            <Text
              style={{
                color: existingConversionPreview.value ? theme.colors.accent : theme.colors.textMuted,
                fontWeight: '700',
                fontSize: 14,
              }}
            >
              {existingConversionPreview.error ||
                (existingConversionPreview.value
                  ? existingConversionPreview.value.presentation.sentence
                  : 'Enter the gold rate to preview this conversion.')}
            </Text>
          </View>

          <CustomInput
            label="Gold rate per gram (₹)"
            value={rate}
            onChangeText={setRate}
            inputMode="decimal"
            placeholder="15000"
            helper="Entered on this device. GoldLedger does not fetch rates."
          />
          <DateSelector label="Transaction date" value={conversionDate} onChange={setConversionDate} />

          <Pressable
            onPress={() => setIncludeAdvance((value) => !value)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}
          >
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                borderWidth: 1.5,
                borderColor: theme.colors.accent,
                backgroundColor: includeAdvance ? theme.colors.accent : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {includeAdvance ? <Ionicons name="checkmark" size={16} color={theme.colors.accentText} /> : null}
            </View>
            <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: 15 }}>
              Include advance in conversion
            </Text>
          </Pressable>

          {includeAdvance ? (
            <CustomInput
              label="How much advance do you want to use?"
              value={advanceAmount}
              onChangeText={setAdvanceAmount}
              inputMode="decimal"
              placeholder="0.00"
              helper={`Available advance ${formatINR(data.advance.availablePaise)}. Only the amount you enter is used.`}
            />
          ) : (
            <Text style={{ color: theme.colors.textMuted, fontSize: 14 }}>
              Advance stays unchanged when this is off. Available {formatINR(data.advance.availablePaise)}.
            </Text>
          )}

          <Text style={{ color: theme.colors.text, fontWeight: '800', fontSize: 15 }}>Unconverted payments</Text>
          {data.income.length === 0 ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: 14 }}>
              No unconverted income. You can still convert advance or switch to Receive Payment.
            </Text>
          ) : (
            data.income.map((row) => {
              const checked = selected.includes(row.id);
              return (
                <Pressable
                  key={row.id}
                  onPress={() => toggleIncome(row.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    padding: 12,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.surface,
                  }}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      borderWidth: 1.5,
                      borderColor: theme.colors.accent,
                      backgroundColor: checked ? theme.colors.accent : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {checked ? <Ionicons name="checkmark" size={14} color={theme.colors.accentText} /> : null}
                  </View>
                  <Text style={{ color: theme.colors.text, flex: 1, fontSize: 14 }}>
                    {formatDisplayDate(row.payment_date)}
                  </Text>
                  <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: 15 }}>
                    {formatINR(row.amount_paise)}
                  </Text>
                </Pressable>
              );
            })
          )}
          <CustomInput label="Conversion notes" value={notes} onChangeText={setNotes} placeholder="Optional" multiline />
        </View>
      ) : null}

      {formError ? <Text style={{ color: theme.colors.danger, fontWeight: '700', fontSize: 14 }}>{formError}</Text> : null}

      <ConfirmationDialog
        visible={confirming}
        title={
          isAddGoldActive
            ? 'Add gold to customer balance?'
            : isReceiveGoldActive
              ? 'Confirm gold received?'
              : isReceivePaymentActive
                ? 'Confirm payment conversion?'
                : 'Complete this conversion?'
        }
        confirmLabel={footerLabel}
        loading={saving}
        onCancel={() => setConfirming(false)}
        onConfirm={handleConfirm}
      >
        {isAddGoldActive && addGoldPreview.value ? (
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Actual Gold: {formatGrams(addGoldPreview.value.actualScaled)}</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Agreed Percentage: {formatPercentage(addGoldPreview.value.percentageBps)}</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Credited Gold: +{formatGrams(addGoldPreview.value.creditedScaled)}</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.colors.text }}>
              New Balance: {formatGrams(addGoldPreview.value.newBalanceScaled)}
            </Text>
          </View>
        ) : null}

        {isReceiveGoldActive && returnGoldPreview.value ? (
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Previous Balance: {formatGrams(returnGoldPreview.value.previousScaled)}</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Gold Returned: -{formatGrams(returnGoldPreview.value.returnedScaled)}</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.colors.text }}>
              Remaining Balance: {formatGrams(returnGoldPreview.value.newBalanceScaled)}
            </Text>
          </View>
        ) : null}

        {isReceivePaymentActive && directPaymentPreview.value ? (
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>
              Payment: {formatINR(directPaymentPreview.value.incomePaise)} ({paymentMethodLabel(paymentMethod)})
            </Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Gold Rate: {formatINR(directPaymentPreview.value.ratePaisePerGram)} / g</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Converted Gold: -{formatGrams(directPaymentPreview.value.convertedScaled)}</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.colors.text }}>
              Remaining Balance: {formatGrams(directPaymentPreview.value.newBalanceScaled)}
            </Text>
          </View>
        ) : null}

        {isConvertExistingActive && existingConversionPreview.value ? (
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Income {formatINR(existingConversionPreview.value.incomePaise)}</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Advance {formatINR(existingConversionPreview.value.advancePaise)}</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Rate {formatINR(existingConversionPreview.value.ratePaisePerGram)} / g</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>Converted {formatGrams(existingConversionPreview.value.convertedScaled)}</Text>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.colors.text }}>
              {existingConversionPreview.value.presentation.sentence}
            </Text>
          </View>
        ) : null}
      </ConfirmationDialog>
    </Screen>
  );
}
