import React, { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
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
import { SecondaryButton } from '../../components/SecondaryButton';
import { addCustomerImage, listCustomerImages } from '../../services/galleryService';
import { formatDisplayDate, todayISODate } from '../../utils/dateUtils';
import { isAppError, userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';

export function CustomerGalleryScreen({ route, navigation }) {
  const customerId = route?.params?.customerId;
  const { theme } = useTheme();
  const { data, loading, error, reload } = useScreenData(
    () => (customerId ? listCustomerImages(customerId) : Promise.resolve(null)),
    [customerId],
  );
  const [sourcePickerOpen, setSourcePickerOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [name, setName] = useState('');
  const [imageDate, setImageDate] = useState(todayISODate());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const pickImage = async (fromCamera) => {
    setSourcePickerOpen(false);
    setFormError('');
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setFormError('Camera permission is required to take a photo.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setFormError('Photo library permission is required to choose an image.');
          return;
        }
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });

      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const rawName = asset.fileName ? asset.fileName.replace(/\.[^.]+$/, '') : 'Customer image';
      setName(rawName || 'Customer image');
      setImageDate(todayISODate());
      setDraft({
        uri: asset.uri,
        mimeType: asset.mimeType || 'image/jpeg',
        fileName: asset.fileName || 'photo.jpg',
      });
    } catch (pickError) {
      setFormError(isAppError(pickError) ? pickError.message : userMessage(pickError));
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
        sourceUri: draft.uri,
        mimeType: draft.mimeType,
        fileName: draft.fileName,
      });
      setDraft(null);
      reload();
    } catch (saveError) {
      setFormError(isAppError(saveError) ? saveError.message : userMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  if (!customerId) return <ErrorState message="This customer could not be opened." />;
  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Screen title="Customer gallery" onBack={() => navigation.goBack()}>
        {formError && !draft ? (
          <Text style={{ color: theme.colors.danger, fontSize: 14, fontWeight: '600' }}>{formError}</Text>
        ) : null}

        {data.length === 0 ? (
          <EmptyState
            icon={<Ionicons name="images-outline" size={36} color={theme.colors.textMuted} />}
            title="No images"
            message="Add documents or photos for this customer only."
          />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingBottom: 80 }}>
            {data.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => navigation.navigate('ImageViewer', { customerId, imageId: item.id })}
                style={({ pressed }) => ({
                  width: '48%',
                  borderRadius: 16,
                  overflow: 'hidden',
                  backgroundColor: theme.colors.surface,
                  borderWidth: 1,
                  borderColor: theme.colors.border,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <View style={{ width: '100%', aspectRatio: 1, backgroundColor: theme.colors.surfaceSecondary }}>
                  {item.display_uri ? (
                    <Image source={{ uri: item.display_uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  ) : null}
                </View>
                <View style={{ padding: 10, gap: 2 }}>
                  <Text numberOfLines={1} style={{ color: theme.colors.text, fontWeight: '700', fontSize: 14 }}>
                    {item.image_name}
                  </Text>
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>
                    {formatDisplayDate(item.image_date)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </Screen>

      <FloatingActionButton
        accessibilityLabel="Add image"
        onPress={() => setSourcePickerOpen(true)}
      />

      <CustomModal visible={sourcePickerOpen} title="Add photo" onClose={() => setSourcePickerOpen(false)}>
        <PrimaryButton label="Take photo with camera" onPress={() => pickImage(true)} />
        <SecondaryButton label="Choose from photo library" onPress={() => pickImage(false)} />
      </CustomModal>

      <CustomModal visible={Boolean(draft)} title="Save image" onClose={() => setDraft(null)}>
        {draft ? (
          <Image
            source={{ uri: draft.uri }}
            style={{ width: '100%', height: 210, borderRadius: 14, backgroundColor: theme.colors.surfaceSecondary }}
            resizeMode="contain"
          />
        ) : null}
        <CustomInput label="Image name" value={name} onChangeText={setName} error={formError} />
        <DateSelector label="Image date" value={imageDate} onChange={setImageDate} />
        <PrimaryButton label="Save image" onPress={save} loading={saving} />
      </CustomModal>
    </View>
  );
}
