import React, { useEffect, useState } from 'react';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { CustomInput } from '../../components/CustomInput';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SecondaryButton } from '../../components/SecondaryButton';
import { FilterChips } from '../../components/FilterChips';
import { CustomModal } from '../../components/CustomModal';
import { CustomerSelectList } from '../../components/CustomerSelectList';
import { THEME_MODES } from '../../utils/constants';
import { formatBytes } from '../../utils/currency';
import { getBusinessProfile, saveBusinessProfile, ThemeMode } from '../../services/settingsService';
import { getStorageInfo } from '../../services/galleryService';
import { shareMonthStatement } from '../../services/statementService';
import { isAppError, userMessage } from '../../utils/errors';
import { todayISODate } from '../../utils/dateUtils';
import { AppNavigation } from '../../navigation/types';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ color: theme.colors.textMuted, fontSize: 12, fontWeight: 800, letterSpacing: 0.6 }}>{title}</div>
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
        {children}
      </div>
    </div>
  );
}

export function SettingsScreen({ navigation }: { navigation: AppNavigation }) {
  const { theme, mode, setMode } = useTheme();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [pickingCustomer, setPickingCustomer] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<{ id: string | null; name: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [storage, setStorage] = useState<{ imageCount: number; bytes: number; missing: number } | null>(null);
  const [businessName, setBusinessName] = useState('');

  useEffect(() => {
    void getBusinessProfile().then((profile) => {
      setBusinessName(profile.name || '');
    });
  }, []);

  const run = async (action: () => Promise<void>) => {
    setError('');
    setMessage('');
    try {
      await action();
    } catch (actionError) {
      setError(isAppError(actionError) ? (actionError as Error).message : userMessage(actionError));
    }
  };

  const share = (format: 'pdf' | 'csv') =>
    run(async () => {
      setExporting(true);
      try {
        await shareMonthStatement({
          customerId: selectedCustomer?.id || null,
          month: todayISODate(),
          format,
        });
        setExportOpen(false);
        setPickingCustomer(false);
        setSelectedCustomer(null);
        setMessage(format === 'pdf' ? 'PDF report downloaded.' : 'CSV report downloaded.');
      } finally {
        setExporting(false);
      }
    });

  const saveShopName = () =>
    run(async () => {
      await saveBusinessProfile({ name: businessName });
      setMessage('Business name updated.');
    });

  return (
    <Screen title="Settings">
      <Section title="APPEARANCE">
        <FilterChips options={THEME_MODES} value={mode} onChange={(val) => void setMode(val as ThemeMode)} />
      </Section>

      <Section title="BUSINESS">
        <CustomInput
          label="Business name"
          value={businessName}
          onChangeText={setBusinessName}
          placeholder="GoldLedger"
        />
        <SecondaryButton label="Save business name" onPress={saveShopName} />
      </Section>

      <Section title="DATA">
        <SecondaryButton
          label="Export this month report"
          onPress={() => {
            setSelectedCustomer(null);
            setPickingCustomer(false);
            setExportOpen(true);
          }}
        />
        <SecondaryButton label="Backup database" onPress={() => navigation.navigate('BackupRestore')} />
        <SecondaryButton label="Restore database" onPress={() => navigation.navigate('BackupRestore')} />
        <SecondaryButton
          label="Storage information"
          onPress={() => run(async () => setStorage(await getStorageInfo()))}
        />
      </Section>

      <Section title="ABOUT APP">
        <div style={{ color: theme.colors.text, fontSize: 18, fontWeight: 700 }}>GoldLedger</div>
        <div style={{ color: theme.colors.textMuted, fontSize: 14 }}>Version 1.0.0</div>
        <div style={{ color: theme.colors.text, fontSize: 14, lineHeight: 1.45 }}>
          A private ledger for gold customers, instalments, advance, and conversions.
        </div>
      </Section>

      {message ? <div style={{ color: theme.colors.success, fontWeight: 700, fontSize: 14 }}>{message}</div> : null}
      {error ? <div style={{ color: theme.colors.danger, fontSize: 14 }}>{error}</div> : null}

      <CustomModal
        visible={exportOpen}
        title="Which customer report do you want to export?"
        onClose={() => setExportOpen(false)}
      >
        <div style={{ color: theme.colors.textMuted, fontSize: 14 }}>
          This month. Advance deposits stay separate from income.
        </div>
        {!pickingCustomer && !selectedCustomer ? (
          <>
            <SecondaryButton label="One customer" onPress={() => setPickingCustomer(true)} />
            <SecondaryButton
              label="All customers"
              onPress={() => setSelectedCustomer({ id: null, name: 'All customers' })}
            />
          </>
        ) : null}
        {pickingCustomer && !selectedCustomer ? (
          <CustomerSelectList
            onSelect={(customer) => {
              setSelectedCustomer({ id: customer.id, name: customer.name });
              setPickingCustomer(false);
            }}
          />
        ) : null}
        {selectedCustomer ? (
          <>
            <div style={{ color: theme.colors.text, fontWeight: 700, fontSize: 16 }}>{selectedCustomer.name}</div>
            <PrimaryButton label="Download PDF" onPress={() => share('pdf')} loading={exporting} />
            <SecondaryButton label="Download CSV" onPress={() => share('csv')} disabled={exporting} />
          </>
        ) : null}
      </CustomModal>

      <CustomModal visible={Boolean(storage)} title="Storage" onClose={() => setStorage(null)}>
        {storage ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
            <div style={{ color: theme.colors.text }}>{storage.imageCount} gallery images</div>
            <div style={{ color: theme.colors.text }}>{formatBytes(storage.bytes)} used by images</div>
            <div style={{ color: theme.colors.textMuted }}>{storage.missing} missing files</div>
          </div>
        ) : null}
      </CustomModal>
    </Screen>
  );
}
