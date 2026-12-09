import { useRef, useState } from 'react';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { CustomInput } from '../../components/CustomInput';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SecondaryButton } from '../../components/SecondaryButton';
import { ConfirmationDialog } from '../../components/ConfirmationDialog';
import { shareBackup, restoreBackupPayload, decodeBackupText, summarizeBackup } from '../../services/backupService';
import { isAppError, userMessage } from '../../utils/errors';
import { formatTimestamp } from '../../utils/dateUtils';
import { AppNavigation } from '../../navigation/types';

export function BackupRestoreScreen({ navigation }: { navigation: AppNavigation }) {
  const { theme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [summary, setSummary] = useState<ReturnType<typeof summarizeBackup> | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [confirmPlain, setConfirmPlain] = useState(false);

  const create = async () => {
    if (!password) {
      setConfirmPlain(true);
      return;
    }
    await writeBackup(password);
  };

  const writeBackup = async (backupPassword: string) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const created = await shareBackup(backupPassword || undefined);
      setMessage(
        created.encrypted
          ? `Encrypted backup downloaded (${created.filename}).`
          : `Unencrypted backup downloaded (${created.filename}).`,
      );
    } catch (backupError) {
      setError(isAppError(backupError) ? (backupError as Error).message : userMessage(backupError));
    } finally {
      setBusy(false);
    }
  };

  const onFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { encrypted?: boolean };
      if (parsed.encrypted && !password) {
        setPendingText(text);
        setError('This backup is encrypted. Enter its password above, then choose the file again.');
        return;
      }
      const payload = await decodeBackupText(text, password);
      setPendingText(text);
      setSummary(summarizeBackup(payload));
      setConfirmRestore(true);
    } catch (restoreError) {
      setError(isAppError(restoreError) ? (restoreError as Error).message : userMessage(restoreError));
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
      setMessage(`Restored ${restored.customers} customers and ${restored.images} images.`);
    } catch (restoreError) {
      setError(isAppError(restoreError) ? (restoreError as Error).message : userMessage(restoreError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Backup and restore" onBack={navigation.goBack}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".goldledger,.json,application/json,application/octet-stream"
        onChange={onFileSelected}
        style={{ display: 'none' }}
      />
      <div style={{ color: theme.colors.textMuted, lineHeight: 1.5, fontSize: 14 }}>
        A backup contains the database and customer images. Use a password of at least 8 characters to encrypt it with AES-256-GCM. Restore replaces every customer and transaction stored in this browser.
      </div>
      <CustomInput
        label="Backup password"
        value={password}
        onChangeText={setPassword}
        type="password"
        placeholder="Optional for export, required for an encrypted file"
      />
      <PrimaryButton label="Create backup" onPress={create} loading={busy} />
      <SecondaryButton
        label="Choose backup to restore"
        onPress={() => fileInputRef.current?.click()}
        disabled={busy}
      />
      {message ? <div style={{ color: theme.colors.success, fontWeight: 700, fontSize: 14 }}>{message}</div> : null}
      {error ? <div style={{ color: theme.colors.danger, fontSize: 14 }}>{error}</div> : null}

      <ConfirmationDialog
        visible={confirmPlain}
        title="Save without encryption?"
        message="Anyone with this file can read customer and financial records. Continue only if you will store it somewhere private."
        confirmLabel="Create backup"
        onCancel={() => setConfirmPlain(false)}
        onConfirm={() => {
          setConfirmPlain(false);
          void writeBackup('');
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 14, color: theme.colors.text }}>
            <div>Created {summary.createdAt ? formatTimestamp(summary.createdAt) : 'unknown'}</div>
            <div>{summary.customers} customers</div>
            <div>{summary.income} income records</div>
            <div>{summary.advances} advance records</div>
            <div>{summary.conversions} conversions</div>
            <div>{summary.images} images</div>
          </div>
        ) : null}
      </ConfirmationDialog>
    </Screen>
  );
}
