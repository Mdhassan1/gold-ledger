import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { IconButton } from '../../components/IconButton';
import { ConfirmationDialog } from '../../components/ConfirmationDialog';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { deleteCustomerImage, listCustomerImages } from '../../services/galleryService';
import { formatDisplayDate } from '../../utils/dateUtils';
import { userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';
import { AppNavigation } from '../../navigation/types';

export function ImageViewerScreen({
  customerId,
  imageId,
  navigation,
}: {
  customerId?: string;
  imageId?: string;
  navigation: AppNavigation;
}) {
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
      <div
        style={{
          height: '100%',
          backgroundColor: '#000',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          color: '#fff',
        }}
      >
        <div>No images in this gallery.</div>
        <IconButton
          icon={<ChevronLeft size={20} />}
          accessibilityLabel="Back"
          onPress={navigation.goBack}
          color="#fff"
          backgroundColor="rgba(255,255,255,0.16)"
        />
      </div>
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
    <div
      style={{
        position: 'relative',
        height: '100%',
        backgroundColor: '#000',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 16,
          right: 16,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          zIndex: 10,
        }}
      >
        <IconButton
          icon={<ChevronLeft size={20} />}
          accessibilityLabel="Back"
          onPress={navigation.goBack}
          color="#fff"
          backgroundColor="rgba(0,0,0,0.55)"
        />
        <div
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.55)',
            borderRadius: 14,
            padding: '8px 12px',
            minWidth: 0,
          }}
        >
          <div
            style={{
              color: '#fff',
              fontWeight: 700,
              fontSize: 15,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {current.image_name}
          </div>
          <div style={{ color: '#E2E8F0', fontSize: 12 }}>
            {formatDisplayDate(current.image_date)} · {currentIndex + 1} of {data.length}
          </div>
        </div>
        <IconButton
          icon={<Trash2 size={18} />}
          accessibilityLabel="Delete image"
          onPress={() => setConfirming(true)}
          color="#fff"
          backgroundColor="rgba(0,0,0,0.55)"
        />
      </div>

      {current.display_uri ? (
        <img
          src={current.display_uri}
          alt={current.image_name}
          style={{ maxWidth: '100%', maxHeight: '78vh', objectFit: 'contain' }}
        />
      ) : (
        <div style={{ color: '#fff', fontSize: 16 }}>Image file missing</div>
      )}

      {data.length > 1 ? (
        <div
          style={{
            position: 'absolute',
            bottom: 24,
            display: 'flex',
            gap: 16,
          }}
        >
          <IconButton
            icon={<ChevronLeft size={20} />}
            accessibilityLabel="Previous image"
            onPress={() => setIndex((i) => (i - 1 + data.length) % data.length)}
            color="#fff"
            backgroundColor="rgba(255,255,255,0.18)"
          />
          <IconButton
            icon={<ChevronRight size={20} />}
            accessibilityLabel="Next image"
            onPress={() => setIndex((i) => (i + 1) % data.length)}
            color="#fff"
            backgroundColor="rgba(255,255,255,0.18)"
          />
        </div>
      ) : null}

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
    </div>
  );
}
