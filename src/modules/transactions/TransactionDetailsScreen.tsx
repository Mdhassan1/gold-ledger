import { useState } from 'react';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { SecondaryButton } from '../../components/SecondaryButton';
import { ConfirmationDialog } from '../../components/ConfirmationDialog';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { getIncome } from '../../services/incomeService';
import { getAdvance } from '../../services/advanceService';
import { getConversion, reverseConversion } from '../../services/conversionService';
import { getGoldMovement, reverseGoldMovement } from '../../services/goldMovementService';
import { balancePresentation, formatGrams, formatINR, formatPercentage } from '../../utils/goldCalculations';
import { formatDisplayDate, formatTimestamp } from '../../utils/dateUtils';
import { paymentMethodLabel } from '../../utils/constants';
import { isAppError, userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';
import { AppNavigation } from '../../navigation/types';
import { AdvanceRow, ConversionRow, GoldMovementRow, IncomeRow } from '../../database/webStore';

type TransactionKind = 'INCOME' | 'ADVANCE' | 'CONVERSION' | 'GOLD_GIVEN' | 'GOLD_RETURNED';

async function loadRecord(kind: TransactionKind, id: string) {
  if (kind === 'INCOME') return getIncome(id);
  if (kind === 'ADVANCE') return getAdvance(id);
  if (kind === 'GOLD_GIVEN' || kind === 'GOLD_RETURNED') return getGoldMovement(id);
  return getConversion(id);
}

function Row({ label, value }: { label: string; value?: string | null }) {
  const { theme } = useTheme();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <div style={{ color: theme.colors.textMuted, fontSize: 12, fontWeight: 700 }}>{label}</div>
      <div style={{ color: theme.colors.text, fontSize: 16, fontWeight: 600 }}>{value || '—'}</div>
    </div>
  );
}

export function TransactionDetailsScreen({
  kind,
  id,
  navigation,
}: {
  kind?: TransactionKind;
  id?: string;
  navigation: AppNavigation;
}) {
  const { theme } = useTheme();
  const { data, loading, error, reload } = useScreenData(
    () => (kind && id ? loadRecord(kind, id) : Promise.resolve(null)),
    [kind, id],
  );
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  if (!kind || !id) return <ErrorState message="This transaction could not be opened." />;
  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  const isMovement = kind === 'GOLD_GIVEN' || kind === 'GOLD_RETURNED';
  const income = kind === 'INCOME' ? (data as IncomeRow) : null;
  const advance = kind === 'ADVANCE' ? (data as AdvanceRow) : null;
  const conversion = kind === 'CONVERSION' ? (data as ConversionRow) : null;
  const movement = isMovement ? (data as GoldMovementRow) : null;

  const reverse = async () => {
    setSaving(true);
    try {
      if (isMovement) {
        await reverseGoldMovement(id);
      } else {
        await reverseConversion(id);
      }
      setConfirming(false);
      navigation.goBack();
    } catch (reverseError) {
      setConfirming(false);
      setMessage(isAppError(reverseError) ? (reverseError as Error).message : userMessage(reverseError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title="Transaction" onBack={navigation.goBack}>
      <div
        style={{
          padding: 16,
          borderRadius: 16,
          backgroundColor: theme.colors.surface,
          border: `1px solid ${theme.colors.border}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {movement ? (
          <>
            <Row
              label="Type"
              value={movement.movement_type === 'GOLD_GIVEN' ? 'Gold Given' : 'Gold Returned'}
            />
            <Row
              label="Calculation mode"
              value={movement.mode === 'MONEY_TO_GRAM' ? 'Money to Gram' : 'Gram Only'}
            />
            <Row label="Status" value={movement.reversed_at ? 'Reversed' : 'Completed'} />
            <Row label="Date" value={formatDisplayDate(movement.transaction_date)} />
            {movement.movement_type === 'GOLD_GIVEN' ? (
              <>
                <Row
                  label="Actual gold given"
                  value={
                    movement.actual_grams_scaled !== null
                      ? formatGrams(movement.actual_grams_scaled)
                      : '—'
                  }
                />
                <Row
                  label="Agreed percentage"
                  value={
                    movement.percentage_bps !== null ? formatPercentage(movement.percentage_bps) : '—'
                  }
                />
                <Row label="Credited gold" value={`+${formatGrams(movement.credited_grams_scaled)}`} />
              </>
            ) : (
              <Row label="Gold returned" value={`-${formatGrams(movement.credited_grams_scaled)}`} />
            )}
            <Row label="Previous balance" value={formatGrams(movement.previous_balance_scaled)} />
            <Row label="New balance" value={formatGrams(movement.new_balance_scaled)} />
            <Row label="Result" value={balancePresentation(movement.new_balance_scaled).sentence} />
            <Row label="Notes" value={movement.notes} />
            <Row label="Recorded" value={formatTimestamp(movement.created_at)} />
          </>
        ) : null}

        {income ? (
          <>
            <Row label="Type" value="Money Received" />
            <Row label="Amount" value={formatINR(income.amount_paise)} />
            <Row label="Date" value={formatDisplayDate(income.payment_date)} />
            <Row label="Method" value={paymentMethodLabel(income.payment_method)} />
            <Row label="Status" value={income.conversion_status === 'CONVERTED' ? 'Converted' : 'Unconverted'} />
            <Row label="Notes" value={income.notes} />
            <Row label="Recorded" value={formatTimestamp(income.created_at)} />
          </>
        ) : null}

        {advance ? (
          <>
            <Row label="Type" value={`Advance ${advance.transaction_type.toLowerCase()}`} />
            <Row label="Amount" value={formatINR(advance.amount_paise)} />
            <Row label="Date" value={formatDisplayDate(advance.transaction_date)} />
            <Row label="Method" value={advance.payment_method ? paymentMethodLabel(advance.payment_method) : '—'} />
            <Row label="Notes" value={advance.notes} />
            <Row label="Recorded" value={formatTimestamp(advance.created_at)} />
          </>
        ) : null}

        {conversion ? (
          <>
            <Row label="Type" value="Money-to-Gram Conversion" />
            <Row label="Status" value={conversion.reversed_at ? 'Reversed' : 'Completed'} />
            <Row label="Date" value={formatDisplayDate(conversion.conversion_date)} />
            <Row label="Previous balance" value={formatGrams(conversion.previous_balance_scaled)} />
            <Row label="Total payment converted" value={formatINR(conversion.total_amount_paise)} />
            <Row label="Income included" value={formatINR(conversion.income_amount_paise)} />
            <Row label="Advance included" value={formatINR(conversion.advance_amount_paise)} />
            <Row label="Gold rate" value={`${formatINR(conversion.gold_rate_paise_per_gram)} / g`} />
            <Row label="Converted grams" value={`-${formatGrams(conversion.converted_grams_scaled)}`} />
            <Row label="New balance" value={formatGrams(conversion.new_balance_scaled)} />
            <Row label="Result" value={balancePresentation(conversion.new_balance_scaled).sentence} />
            <Row label="Notes" value={conversion.notes} />
            <Row label="Recorded" value={formatTimestamp(conversion.created_at)} />
          </>
        ) : null}
      </div>

      {message ? <div style={{ color: theme.colors.danger, fontSize: 14 }}>{message}</div> : null}

      {conversion && !conversion.reversed_at ? (
        <SecondaryButton label="Reverse conversion" danger onPress={() => setConfirming(true)} />
      ) : null}

      {movement && !movement.reversed_at ? (
        <SecondaryButton label="Reverse gold transaction" danger onPress={() => setConfirming(true)} />
      ) : null}

      <div style={{ color: theme.colors.textMuted, fontSize: 13, lineHeight: 1.45 }}>
        Completed transactions are immutable for audit integrity. A reversal records an offsetting ledger entry and preserves history.
      </div>

      <ConfirmationDialog
        visible={confirming}
        title={isMovement ? 'Reverse this gold transaction?' : 'Reverse this conversion?'}
        message={
          isMovement
            ? 'The original record stays in history and an offsetting ledger entry restores the customer gold balance.'
            : 'The original conversion stays in history. Gold balance, advance, and the included income will be restored.'
        }
        confirmLabel="Reverse"
        destructive
        loading={saving}
        onCancel={() => setConfirming(false)}
        onConfirm={reverse}
      />
    </Screen>
  );
}
