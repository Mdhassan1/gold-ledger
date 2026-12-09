import React, { useState } from 'react';
import { Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { CustomInput } from '../../components/CustomInput';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SecondaryButton } from '../../components/SecondaryButton';
import { ConfirmationDialog } from '../../components/ConfirmationDialog';
import {
  decodeBackupText,
  restoreBackupPayload,
  shareBackup,
  summarizeBackup,
} from '../../services/backupService';
import { getFileStore } from '../../services/fileStore';
import { isAppError, userMessage } from '../../utils/errors';
import { formatTimestamp } from '../../utils/dateUtils';
import { useSecurity } from '../../context/SecurityContext';

export function BackupRestoreScreen({ navigation }) {
  const { theme } = useTheme();
  const security = useSecurity();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [summary, setSummary] = useState(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [confirmPlain, setConfirmPlain] = useState(false);

  const create = async () => {
    if (!password) {
      setConfirmPlain(true);
      return;
    }
    await writeBackup(password);
  };

  const writeBackup = async (backupPassword) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const created = await shareBackup(backupPassword || undefined);
      setMessage(
        created.encrypted
          ? `Encrypted backup created (${created.filename}).`
          : `Unencrypted backup created (${created.filename}).`,
      );
    } catch (backupError) {
      setError(isAppError(backupError) ? backupError.message : userMessage(backupError));
    } finally {
      setBusy(false);
    }
  };

  const pickBackupFile = async () => {
    setError('');
    setMessage('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.length) return;
      setBusy(true);
      const asset = result.assets[0];
      const text = await getFileStore().readTextFile(asset.uri);
      const parsed = JSON.parse(text);
      if (parsed.encrypted && !password) {
        setPendingText(text);
        setError('This backup is encrypted. Enter its password above, then tap Restore.');
        return;
      }
      const payload = await decodeBackupText(text, password);
      setPendingText(text);
      setSummary(summarizeBackup(payload));
      setConfirmRestore(true);
    } catch (restoreError) {
      setError(isAppError(restoreError) ? restoreError.message : userMessage(restoreError));
    } finally {
      setBusy(false);
    }
  };

  const unlockPending = async () => {
    if (!pendingText) {
      await pickBackupFile();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = await decodeBackupText(pendingText, password);
      setSummary(summarizeBackup(payload));
      setConfirmRestore(true);
    } catch (restoreError) {
      setError(isAppError(restoreError) ? restoreError.message : userMessage(restoreError));
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    try {
      const payload = await decodeBackupText(pendingText, password);
      const restored = await restoreBackupPayload(payload);
      setConfirmRestore(false);
      setPendingText('');
      if (security?.refresh) {
        await security.refresh();
      }
      setMessage(`Restored ${restored.customers} customers and ${restored.images} images.`);
    } catch (restoreError) {
      setError(isAppError(restoreError) ? restoreError.message : userMessage(restoreError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Backup and restore" onBack={() => navigation.goBack()}>
      <Text style={{ color: theme.colors.textMuted, lineHeight: 20, fontSize: 14 }}>
        A backup contains the SQLite database and customer images. Use a password of at least 8 characters to encrypt it with AES-256-GCM. Restore replaces every customer and transaction stored on this device.
      </Text>
      <CustomInput
        label="Backup password"
        value={password}
        onChangeText={setPassword}
        type="password"
        placeholder="Optional for export, required for an encrypted file"
      />
      <PrimaryButton label="Create backup" onPress={create} loading={busy} />
      <SecondaryButton
        label={pendingText ? 'Unlock selected backup' : 'Choose backup to restore'}
        onPress={pendingText ? unlockPending : pickBackupFile}
        disabled={busy}
      />
      {pendingText ? (
        <SecondaryButton
          compact
          label="Choose a different file"
          onPress={pickBackupFile}
          disabled={busy}
        />
      ) : null}
      {message ? <Text style={{ color: theme.colors.success, fontWeight: '700', fontSize: 14 }}>{message}</Text> : null}
      {error ? <Text style={{ color: theme.colors.danger, fontSize: 14 }}>{error}</Text> : null}

      <ConfirmationDialog
        visible={confirmPlain}
        title="Save without encryption?"
        message="Anyone with this file can read customer and financial records. Continue only if you will store it somewhere private."
        confirmLabel="Create backup"
        onCancel={() => setConfirmPlain(false)}
        onConfirm={() => {
          setConfirmPlain(false);
          writeBackup('');
        }}
      />

      <ConfirmationDialog
        visible={confirmRestore}
        title="Replace all data?"
        confirmLabel="Restore"
        destructive
        loading={busy}
        onCancel={() => setConfirmRestore(false)}
        onConfirm={restore}
      >
        {summary ? (
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>
              Created {summary.createdAt ? formatTimestamp(summary.createdAt) : 'unknown'}
            </Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>{summary.customers} customers</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>{summary.income} income records</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>{summary.advances} advance records</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>{summary.conversions} conversions</Text>
            <Text style={{ fontSize: 14, color: theme.colors.text }}>{summary.images} images</Text>
          </View>
        ) : null}
      </ConfirmationDialog>
    </Screen>
  );
}
