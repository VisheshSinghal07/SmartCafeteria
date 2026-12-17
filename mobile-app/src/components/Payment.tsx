import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CreditCard, Smartphone, Store } from 'lucide-react-native';
import { AppText } from './AppText';
import { Button } from './Button';
import type { DemoMethod } from '../services/cafeteria.service';
import { colors, radius, spacing } from '../theme';

export type PaymentChoice = 'COUNTER' | DemoMethod;

const choices = [
  { value: 'COUNTER', label: 'Pay at counter', detail: 'Cash, UPI or card. Cooking starts once you pay.', icon: Store },
  { value: 'UPI', label: 'UPI', detail: 'Demo — no money is taken', icon: Smartphone },
  { value: 'CARD', label: 'Credit / debit card', detail: 'Demo — no money is taken', icon: CreditCard },
] as const;

export const PaymentMethodList: React.FC<{
  value: PaymentChoice;
  onChange: (value: PaymentChoice) => void;
  demoPayments: boolean;
}> = ({ value, onChange, demoPayments }) => (
  <View style={styles.list} accessibilityRole="radiogroup">
    {choices
      .filter(choice => demoPayments || choice.value === 'COUNTER')
      .map(({ value: option, label, detail, icon: Icon }) => {
        const on = option === value;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.option, on && styles.optionOn]}
          >
            <Icon size={20} color={colors.ink} />
            <View style={styles.flex}>
              <AppText variant="bodyMedium">{label}</AppText>
              <AppText variant="caption" tone="ink3">
                {detail}
              </AppText>
            </View>
            <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.radioDot} />}</View>
          </Pressable>
        );
      })}
  </View>
);

/** A stand-in for a payment gateway. It asks for no card or UPI details and takes no money. */
export const DemoPaymentSheet: React.FC<{
  method: DemoMethod | null;
  amount: string;
  busy: boolean;
  onPay: (method: DemoMethod) => void;
  onClose: () => void;
}> = ({ method, amount, busy, onPay, onClose }) => {
  const insets = useSafeAreaInsets();
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <Modal visible={method !== null} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Cancel payment" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.badge}>
          <AppText variant="label" tone="warn">
            Demo payment · no money is taken
          </AppText>
        </View>
        <AppText variant="caption" tone="ink3">
          Paying by {method === 'CARD' ? 'card' : 'UPI'}
        </AppText>
        <AppText variant="display">{amount}</AppText>
        <Button title={`Pay ${amount}`} onPress={() => method && onPay(method)} isLoading={busy} style={styles.pay} />
        <Button title="Cancel" variant="secondary" onPress={close} disabled={busy} />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.ink },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.ink },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xl,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: spacing.sm,
    alignItems: 'stretch',
  },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.warnSoft, borderRadius: 8, paddingHorizontal: spacing.md, paddingVertical: 6, marginBottom: spacing.sm },
  pay: { marginTop: spacing.md },
});
