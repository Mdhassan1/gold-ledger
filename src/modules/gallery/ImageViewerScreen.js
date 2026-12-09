import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { IconButton } from '../../components/IconButton';
import { ConfirmationDialog } from '../../components/ConfirmationDialog';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { deleteCustomerImage, listCustomerImages } from '../../services/galleryService';
import { formatDisplayDate } from '../../utils/dateUtils';
import { userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';

export function ImageViewerScreen({ route, navigation }) {
  const customerId = route?.params?.customerId;
  const imageId = route?.params?.imageId;
  const { data, loading, error, reload } = useScreenData(
    () => (customerId ? listCustomerImages(customerId) : Promise.resolve(null)),
    [customerId],
  );
  const [index, setIndex] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (data?.length && imageId) {
      const idx = data.findIndex((img) => img.id === imageId);
      if (idx >= 0) setIndex(idx);
    }
  }, [data, imageId]);

  if (!customerId) return <ErrorState message="This customer could not be opened." />;
  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data || !data.length) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: '#000',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
        }}
      >
        <Text style={{ color: '#fff', fontSize: 16 }}>No images in this gallery.</Text>
        <IconButton
          icon={<Ionicons name="chevron-back" size={22} color="#fff" />}
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          backgroundColor="rgba(255,255,255,0.18)"
        />
      </SafeAreaView>
    );
  }

  const currentIndex = Math.min(index, data.length - 1);
  const current = data[currentIndex];

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteCustomerImage(customerId, current.id);
      setConfirming(false);
      if (data.length === 1) navigation.goBack();
      else reload();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#000', justifyContent: 'space-between' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 16,
          paddingTop: 8,
        }}
      >
        <IconButton
          icon={<Ionicons name="chevron-back" size={22} color="#fff" />}
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          backgroundColor="rgba(255,255,255,0.16)"
        />
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(255,255,255,0.12)',
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}
        >
          <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>
            {current.image_name}
          </Text>
          <Text style={{ color: '#E2E8F0', fontSize: 12 }}>
            {formatDisplayDate(current.image_date)} · {currentIndex + 1} of {data.length}
          </Text>
        </View>
        <IconButton
          icon={<Ionicons name="trash-outline" size={20} color="#fff" />}
          accessibilityLabel="Delete image"
          onPress={() => setConfirming(true)}
          backgroundColor="rgba(255,255,255,0.16)"
        />
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12 }}>
        {current.display_uri ? (
          <Image
            source={{ uri: current.display_uri }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
          />
        ) : (
          <Text style={{ color: '#fff', fontSize: 16 }}>Image file missing</Text>
        )}
      </View>

      {data.length > 1 ? (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            gap: 20,
            paddingBottom: 20,
          }}
        >
          <IconButton
            icon={<Ionicons name="chevron-back" size={22} color="#fff" />}
            accessibilityLabel="Previous image"
            onPress={() => setIndex((i) => (i - 1 + data.length) % data.length)}
            backgroundColor="rgba(255,255,255,0.18)"
          />
          <IconButton
            icon={<Ionicons name="chevron-forward" size={22} color="#fff" />}
            accessibilityLabel="Next image"
            onPress={() => setIndex((i) => (i + 1) % data.length)}
            backgroundColor="rgba(255,255,255,0.18)"
          />
        </View>
      ) : (
        <View style={{ height: 24 }} />
      )}

      <ConfirmationDialog
        visible={confirming}
        title="Delete this image?"
        message="The photo and its record will be removed from this customer's gallery."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onCancel={() => setConfirming(false)}
        onConfirm={remove}
      />
    </SafeAreaView>
  );
}
