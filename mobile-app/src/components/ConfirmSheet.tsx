import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TriangleAlert } from 'lucide-react-native';
import { colors, radius, spacing } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';

interface Props {
  visible: boolean;
  title: string;
  message: string;
  /** Leave out, with onConfirm, for a message that only needs dismissing. */
  confirmLabel?: string;
  cancelLabel: string;
  busy?: boolean;
  onConfirm?: () => void;
  onClose: () => void;
}

/** Bottom sheet for confirming something that can't be undone, or explaining why it can't be done. */
export const ConfirmSheet: React.FC<Props> = ({ visible, title, message, confirmLabel, cancelLabel, busy, onConfirm, onClose }) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={cancelLabel} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.icon}>
          <TriangleAlert size={24} color={colors.critical} />
        </View>
        <AppText variant="heading" align="center">
          {title}
        </AppText>
        <AppText variant="callout" tone="ink2" align="center">
          {message}
        </AppText>
        <View style={styles.actions}>
          {confirmLabel && onConfirm && <Button title={confirmLabel} variant="danger" onPress={onConfirm} isLoading={busy} />}
          <Button title={cancelLabel} variant={confirmLabel ? 'secondary' : 'primary'} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xxl,
    gap: spacing.sm,
  },
  icon: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: spacing.sm,
  },
  actions: { gap: spacing.sm, marginTop: spacing.lg },
});
