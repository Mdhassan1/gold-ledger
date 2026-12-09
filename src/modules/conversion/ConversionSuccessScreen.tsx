import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SecondaryButton } from '../../components/SecondaryButton';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { getConversion } from '../../services/conversionService';
import { getCustomer } from '../../services/customerService';
import { balancePresentation, formatGrams, formatINR } from '../../utils/goldCalculations';
import { formatDisplayDate } from '../../utils/dateUtils';
import { userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';
import { AppNavigation } from '../../navigation/types';

export function ConversionSuccessScreen({
  customerId,
  conversionId,
  navigation,
}: {
  customerId?: string;
  conversionId?: string;
  navigation: AppNavigation;
}) {
  const { theme } = useTheme();
  const { data, loading, error, reload } = useScreenData(async () => {
    if (!customerId || !conversionId) return null;
    const [conversion, customer] = await Promise.all([getConversion(conversionId), getCustomer(customerId)]);
    return { conversion, customer };
  }, [customerId, conversionId]);

  if (!customerId || !conversionId) return <ErrorState message="This conversion could not be opened." />;
  if (loading && !data) return <LoadingState label="Saving confirmed" />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  const conversion = data.conversion;
  const presentation = balancePresentation(conversion.new_balance_scaled);

  return (
    <Screen title="Conversion complete">
      <div
        style={{
          padding: 20,
          borderRadius: 18,
          backgroundColor: theme.colors.surface,
          border: `1px solid ${theme.colors.border}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ color: theme.colors.success, fontWeight: 800, fontSize: 14 }}>CONVERSION SAVED</div>
        <div style={{ color: theme.colors.text, fontSize: 22, fontWeight: 700 }}>{data.customer.name}</div>
        <div style={{ color: theme.colors.textMuted, fontSize: 14 }}>{formatDisplayDate(conversion.conversion_date)}</div>
        <div style={{ color: theme.colors.text, fontSize: 15 }}>Previous balance {formatGrams(conversion.previous_balance_scaled)}</div>
        <div style={{ color: theme.colors.text, fontSize: 15 }}>Income {formatINR(conversion.income_amount_paise)}</div>
        <div style={{ color: theme.colors.text, fontSize: 15 }}>Advance {formatINR(conversion.advance_amount_paise)}</div>
        <div style={{ color: theme.colors.text, fontSize: 15 }}>Rate {formatINR(conversion.gold_rate_paise_per_gram)} / g</div>
        <div style={{ color: theme.colors.text, fontSize: 15 }}>Converted {formatGrams(conversion.converted_grams_scaled)}</div>
        <div style={{ color: theme.colors.text, fontSize: 18, fontWeight: 700 }}>
          New balance {formatGrams(conversion.new_balance_scaled)}
        </div>
        <div style={{ color: theme.colors.accent, fontWeight: 700, fontSize: 15 }}>{presentation.sentence}</div>
      </div>
      <PrimaryButton
        label="Back to customer"
        onPress={() => navigation.replace('CustomerDetails', { customerId })}
      />
      <SecondaryButton label="Go to home" onPress={navigation.goHome} />
    </Screen>
  );
}
