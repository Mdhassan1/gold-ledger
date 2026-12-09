import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

export function ConfirmationDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
  children,
}) {
  const { theme } = useTheme();
  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="fade"
      onRequestClose={loading ? undefined : onCancel}
      statusBarTranslucent
    >
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.overlay,
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <Pressable
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
          onPress={loading ? undefined : onCancel}
        />
        <View
          style={{
            backgroundColor: theme.colors.surface,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: theme.colors.border,
            padding: 20,
            gap: 14,
          }}
        >
          <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: '800' }}>
            {title}
          </Text>
          {message ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: 14, lineHeight: 20 }}>
              {message}
            </Text>
          ) : null}
          {children}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            <View style={{ flex: 1 }}>
              <SecondaryButton label={cancelLabel} onPress={onCancel} disabled={loading} />
            </View>
            <View style={{ flex: 1 }}>
              {destructive ? (
                <SecondaryButton
                  label={confirmLabel}
                  danger
                  onPress={onConfirm}
                  loading={loading}
                />
              ) : (
                <PrimaryButton
                  label={confirmLabel}
                  onPress={onConfirm}
                  loading={loading}
                />
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
