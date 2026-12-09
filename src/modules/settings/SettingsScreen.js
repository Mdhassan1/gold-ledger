import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { CustomInput } from '../../components/CustomInput';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SecondaryButton } from '../../components/SecondaryButton';
import { FilterChips } from '../../components/FilterChips';
import { CustomModal } from '../../components/CustomModal';
import { CustomerSelectList } from '../../components/CustomerSelectList';
import { LOCK_TIMEOUTS, THEME_MODES } from '../../utils/constants';
import { formatBytes } from '../../utils/currency';
import { getBusinessProfile, saveBusinessProfile } from '../../services/settingsService';
import { getStorageInfo } from '../../services/galleryService';
import { shareMonthStatement } from '../../services/statementService';
import { isAppError, userMessage } from '../../utils/errors';
import { todayISODate } from '../../utils/dateUtils';
import { useSecurity } from '../../context/SecurityContext';

function Section({ title, children }) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: theme.colors.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.7 }}>
        {title}
      </Text>
      <View
        style={{
          padding: 16,
          borderRadius: 16,
          backgroundColor: theme.colors.surface,
          borderWidth: 1,
          borderColor: theme.colors.border,
          gap: 12,
        }}
      >
        {children}
      </View>
    </View>
  );
}

export function SettingsScreen({ navigation }) {
  const { theme, mode, setMode } = useTheme();
  const securityContext = useSecurity();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [pickingCustomer, setPickingCustomer] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [storage, setStorage] = useState(null);
  const [businessName, setBusinessName] = useState('');

  // App Lock modal state
  const [pinModal, setPinModal] = useState(null); // 'enable' | 'change' | 'disable' | null
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  useEffect(() => {
    getBusinessProfile()
      .then((profile) => setBusinessName(profile.name || ''))
      .catch(() => {});
  }, []);

  const run = async (action) => {
    setError('');
    setMessage('');
    try {
      await action();
    } catch (actionError) {
      setError(isAppError(actionError) ? actionError.message : userMessage(actionError));
    }
  };

  const share = (format) =>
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
        setMessage(format === 'pdf' ? 'PDF statement ready to share.' : 'CSV statement ready to share.');
      } finally {
        setExporting(false);
      }
    });

  const saveShopName = () =>
    run(async () => {
      await saveBusinessProfile({ name: businessName });
      setMessage('Business name updated.');
    });

  const openPinModal = (kind) => {
    setPinModal(kind);
    setCurrentPin('');
    setNewPin('');
    setPinError('');
  };

  const submitPinModal = async () => {
    if (!securityContext) return;
    setPinBusy(true);
    setPinError('');
    try {
      if (pinModal === 'enable') {
        await securityContext.enablePin(newPin);
        setMessage('App PIN lock enabled.');
      } else if (pinModal === 'change') {
        await securityContext.updatePin(currentPin, newPin);
        setMessage('App PIN updated.');
      } else if (pinModal === 'disable') {
        await securityContext.disablePin(currentPin);
        setMessage('App PIN lock removed.');
      }
      setPinModal(null);
    } catch (err) {
      setPinError(isAppError(err) ? err.message : userMessage(err));
    } finally {
      setPinBusy(false);
    }
  };

  return (
    <Screen title="Settings">
      <Section title="APPEARANCE">
        <FilterChips options={THEME_MODES} value={mode} onChange={(val) => setMode(val)} />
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

      {securityContext ? (
        <Section title="SECURITY">
          {securityContext.security.hasPin ? (
            <>
              <Text style={{ color: theme.colors.text, fontSize: 14, fontWeight: '600' }}>
                App lock PIN is active.
              </Text>
              <FilterChips
                options={LOCK_TIMEOUTS.map((t) => ({ id: t.id, label: t.label }))}
                value={securityContext.security.timeout}
                onChange={(val) => securityContext.updateTimeout(val)}
              />
              {securityContext.biometricAvailable ? (
                <SecondaryButton
                  label={
                    securityContext.security.biometricEnabled
                      ? 'Disable fingerprint unlock'
                      : 'Enable fingerprint unlock'
                  }
                  onPress={() =>
                    securityContext.toggleBiometric(!securityContext.security.biometricEnabled)
                  }
                />
              ) : null}
              <SecondaryButton label="Change PIN" onPress={() => openPinModal('change')} />
              <SecondaryButton label="Remove PIN" danger onPress={() => openPinModal('disable')} />
              <SecondaryButton label="Lock app now" onPress={securityContext.lockNow} />
            </>
          ) : (
            <>
              <Text style={{ color: theme.colors.textMuted, fontSize: 14 }}>
                Protect customer ledgers with a 4 to 8 digit PIN lock.
              </Text>
              <SecondaryButton label="Set up app PIN" onPress={() => openPinModal('enable')} />
            </>
          )}
        </Section>
      ) : null}

      <Section title="DATA">
        <SecondaryButton
          label="Export this month statement"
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
        <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: '800' }}>GoldLedger</Text>
        <Text style={{ color: theme.colors.textMuted, fontSize: 14 }}>Version 1.0.0 · Offline Android Ledger</Text>
        <Text style={{ color: theme.colors.text, fontSize: 14, lineHeight: 20 }}>
          A private ledger for gold customers, gram settlements, instalments, advance, and conversions.
        </Text>
      </Section>

      {message ? <Text style={{ color: theme.colors.success, fontWeight: '700', fontSize: 14 }}>{message}</Text> : null}
      {error ? <Text style={{ color: theme.colors.danger, fontSize: 14 }}>{error}</Text> : null}

      <CustomModal
        visible={exportOpen}
        title="Which customer statement do you want to export?"
        onClose={() => setExportOpen(false)}
      >
        <Text style={{ color: theme.colors.textMuted, fontSize: 14 }}>
          This month. Advance deposits stay separate from income.
        </Text>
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
            <Text style={{ color: theme.colors.text, fontWeight: '800', fontSize: 16 }}>
              {selectedCustomer.name}
            </Text>
            <PrimaryButton label="Share PDF statement" onPress={() => share('pdf')} loading={exporting} />
            <SecondaryButton label="Share CSV statement" onPress={() => share('csv')} disabled={exporting} />
          </>
        ) : null}
      </CustomModal>

      <CustomModal visible={Boolean(storage)} title="Storage" onClose={() => setStorage(null)}>
        {storage ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.colors.text, fontSize: 15 }}>{storage.imageCount} gallery images</Text>
            <Text style={{ color: theme.colors.text, fontSize: 15 }}>{formatBytes(storage.bytes)} used by images</Text>
            <Text style={{ color: theme.colors.textMuted, fontSize: 14 }}>{storage.missing} missing files</Text>
          </View>
        ) : null}
      </CustomModal>

      <CustomModal
        visible={Boolean(pinModal)}
        title={
          pinModal === 'enable'
            ? 'Set up app PIN'
            : pinModal === 'change'
              ? 'Change app PIN'
              : 'Remove app PIN'
        }
        onClose={() => setPinModal(null)}
      >
        {pinModal === 'change' || pinModal === 'disable' ? (
          <CustomInput
            label="Current PIN"
            value={currentPin}
            onChangeText={setCurrentPin}
            inputMode="numeric"
            type="password"
            maxLength={8}
          />
        ) : null}
        {pinModal === 'enable' || pinModal === 'change' ? (
          <CustomInput
            label="New PIN (4–8 digits)"
            value={newPin}
            onChangeText={setNewPin}
            inputMode="numeric"
            type="password"
            maxLength={8}
          />
        ) : null}
        {pinError ? <Text style={{ color: theme.colors.danger, fontSize: 13, fontWeight: '700' }}>{pinError}</Text> : null}
        <PrimaryButton
          label={pinModal === 'disable' ? 'Remove PIN' : 'Save PIN'}
          onPress={submitPinModal}
          loading={pinBusy}
        />
      </CustomModal>
    </Screen>
  );
}
