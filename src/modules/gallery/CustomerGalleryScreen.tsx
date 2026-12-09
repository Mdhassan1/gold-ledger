import { useRef, useState } from 'react';
import { Images } from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { FloatingActionButton } from '../../components/FloatingActionButton';
import { EmptyState } from '../../components/EmptyState';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { CustomModal } from '../../components/CustomModal';
import { CustomInput } from '../../components/CustomInput';
import { DateSelector } from '../../components/DateSelector';
import { PrimaryButton } from '../../components/PrimaryButton';
import { addCustomerImage, listCustomerImages } from '../../services/galleryService';
import { readFileAsDataUrl } from '../../services/fileStore';
import { formatDisplayDate, todayISODate } from '../../utils/dateUtils';
import { isAppError, userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';
import { AppNavigation } from '../../navigation/types';

interface DraftImage {
  dataUrl: string;
  mimeType: string;
  fileName: string;
}

export function CustomerGalleryScreen({
  customerId,
  navigation,
}: {
  customerId?: string;
  navigation: AppNavigation;
}) {
  const { theme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { data, loading, error, reload } = useScreenData(
    () => (customerId ? listCustomerImages(customerId) : Promise.resolve(null)),
    [customerId],
  );
  const [draft, setDraft] = useState<DraftImage | null>(null);
  const [name, setName] = useState('');
  const [imageDate, setImageDate] = useState(todayISODate());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const onFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setName(file.name.replace(/\.[^.]+$/, '') || 'Customer image');
      setImageDate(todayISODate());
      setFormError('');
      setDraft({ dataUrl, mimeType: file.type || 'image/jpeg', fileName: file.name });
    } catch (readError) {
      setFormError(isAppError(readError) ? (readError as Error).message : userMessage(readError));
    }
  };

  const save = async () => {
    if (!customerId || !draft) return;
    setSaving(true);
    setFormError('');
    try {
      await addCustomerImage({
        customerId,
        imageName: name,
        imageDate,
        sourceUri: draft.dataUrl,
        mimeType: draft.mimeType,
        fileName: draft.fileName,
      });
      setDraft(null);
      reload();
    } catch (saveError) {
      setFormError(isAppError(saveError) ? (saveError as Error).message : userMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  if (!customerId) return <ErrorState message="This customer could not be opened." />;
  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  return (
    <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Screen title="Customer gallery" onBack={navigation.goBack}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={onFileSelected}
          style={{ display: 'none' }}
        />

        {formError && !draft ? (
          <div style={{ color: theme.colors.danger, fontSize: 14 }}>{formError}</div>
        ) : null}

        {data.length === 0 ? (
          <EmptyState
            icon={<Images size={36} />}
            title="No images"
            message="Add documents or photos for this customer only."
          />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, paddingBottom: 72 }}>
            {data.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigation.navigate('ImageViewer', { customerId, imageId: item.id })}
                style={{
                  borderRadius: 16,
                  overflow: 'hidden',
                  backgroundColor: theme.colors.surface,
                  border: `1px solid ${theme.colors.border}`,
                  padding: 0,
                  textAlign: 'left',
                }}
              >
                <div style={{ width: '100%', aspectRatio: '1 / 1', backgroundColor: theme.colors.surfaceSecondary }}>
                  {item.display_uri ? (
                    <img
                      src={item.display_uri}
                      alt={item.image_name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : null}
                </div>
                <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div
                    style={{
                      color: theme.colors.text,
                      fontWeight: 700,
                      fontSize: 14,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {item.image_name}
                  </div>
                  <div style={{ color: theme.colors.textMuted, fontSize: 12 }}>
                    {formatDisplayDate(item.image_date)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </Screen>

      <FloatingActionButton
        accessibilityLabel="Add image"
        onPress={() => fileInputRef.current?.click()}
      />

      <CustomModal visible={Boolean(draft)} title="Save image" onClose={() => setDraft(null)}>
        {draft ? (
          <img
            src={draft.dataUrl}
            alt="Preview"
            style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 14 }}
          />
        ) : null}
        <CustomInput label="Image name" value={name} onChangeText={setName} error={formError} />
        <DateSelector label="Image date" value={imageDate} onChange={setImageDate} />
        <PrimaryButton label="Save image" onPress={save} loading={saving} />
      </CustomModal>
    </div>
  );
}
