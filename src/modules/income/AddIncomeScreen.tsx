import { useRef, useState } from 'react';
import { Screen } from '../../components/Screen';
import { CustomInput } from '../../components/CustomInput';
import { DateSelector } from '../../components/DateSelector';
import { FilterChips } from '../../components/FilterChips';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ConfirmationDialog } from '../../components/ConfirmationDialog';
import { ErrorState } from '../../components/ErrorState';
import { PAYMENT_METHODS, paymentMethodLabel } from '../../utils/constants';
import { todayISODate, formatDisplayDate } from '../../utils/dateUtils';
import { addIncome, getIncomeSummary } from '../../services/incomeService';
import { formatINR } from '../../utils/goldCalculations';
import { isAppError, userMessage } from '../../utils/errors';
import { useTheme } from '../../theme/ThemeProvider';
import { AppNavigation } from '../../navigation/types';

function formatAmount(amount: string) {
  const text = String(amount || '').trim();
  return text ? `₹${text}` : '₹0';
}

export function AddIncomeScreen({
  customerId,
  navigation,
}: {
  customerId?: string;
  navigation: AppNavigation;
}) {
  const { theme } = useTheme();
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayISODate());
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  const savingRef = useRef(false);

  const save = async () => {
    if (!customerId || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await addIncome({ customerId, amount, paymentDate, paymentMethod, notes });
      const summary = await getIncomeSummary(customerId);
      setConfirming(false);
      setSaved(summary.unconvertedPaise);
      setAmount('');
      setNotes('');
    } catch (saveError) {
      setConfirming(false);
      setError(isAppError(saveError) ? (saveError as Error).message : userMessage(saveError));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!customerId) return <ErrorState message="This customer could not be opened." />;

  return (
    <Screen
      title="Add income"
      onBack={navigation.goBack}
      footer={<PrimaryButton label="Done" onPress={() => setConfirming(true)} disabled={!amount.trim()} />}
    >
      <CustomInput
        label="Amount (₹)"
        value={amount}
        onChangeText={setAmount}
        inputMode="decimal"
        placeholder="0.00"
        error={error}
      />
      <DateSelector label="Payment date" value={paymentDate} onChange={setPaymentDate} />
      <div style={{ color: theme.colors.text, fontWeight: 700, fontSize: 13 }}>Payment method</div>
      <FilterChips options={PAYMENT_METHODS} value={paymentMethod} onChange={setPaymentMethod} />
      <CustomInput label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional" multiline />
      {saved !== null ? (
        <div style={{ color: theme.colors.success, fontWeight: 700, fontSize: 14 }}>
          Saved. Unconverted income is now {formatINR(saved)}.
        </div>
      ) : null}
      <ConfirmationDialog
        visible={confirming}
        title="Save this income?"
        message={`${formatAmount(amount)} by ${paymentMethodLabel(paymentMethod)} on ${formatDisplayDate(paymentDate)}. Each payment is stored separately.`}
        confirmLabel="Save income"
        loading={saving}
        onCancel={() => setConfirming(false)}
        onConfirm={save}
      />
    </Screen>
  );
}
