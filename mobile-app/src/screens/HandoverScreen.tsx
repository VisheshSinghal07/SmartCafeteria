import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { AlertCircle, Check, CheckCircle2, Clock, LogOut, ScanLine, X } from 'lucide-react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Field } from '../components/Field';
import { cafeteriaService, HandoverOrder, HandoverProof } from '../services/cafeteria.service';
import { useAuthStore } from '../store/authStore';
import { colors, spacing } from '../theme';
import { getErrorMessage } from '../lib/format';

/** Scan a customer's QR code (or type number and PIN), then give them the dishes that are ready. */
export const HandoverScreen: React.FC = () => {
  const { user, logout } = useAuthStore();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [order, setOrder] = useState<HandoverOrder | null>(null);
  const [proof, setProof] = useState<HandoverProof | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [typing, setTyping] = useState(false);
  const [number, setNumber] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  // The camera reports the same code many times a second; only the first one counts.
  const handled = useRef(false);
  // The phone's own full-screen scanner (Google's on Android, Apple's on iOS) reads codes far faster
  // than the in-page camera, so the in-page camera is only a fallback.
  const [fastScanner, setFastScanner] = useState(CameraView.isModernBarcodeScannerAvailable);

  const show = (next: HandoverOrder) => {
    setOrder(next);
    // Nothing ticked means everything ready; staff tick only when giving some of it.
    setPicked([]);
  };

  const lookup = async (next: HandoverProof) => {
    setBusy(true);
    setMessage(null);
    try {
      show(await cafeteriaService.lookupHandover(next));
      setProof(next);
    } catch (error) {
      setMessage({ text: getErrorMessage(error, 'Could not find that order.'), ok: false });
    } finally {
      setBusy(false);
    }
  };

  const onScan = (data: string) => {
    if (handled.current) return;
    handled.current = true;
    Vibration.vibrate(60);
    void lookup({ code: data });
  };
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!CameraView.isModernBarcodeScannerAvailable) return undefined;
    const subscription = CameraView.onModernBarcodeScanned(({ data }) => {
      // Android closes its scanner by itself.
      if (Platform.OS === 'ios') void CameraView.dismissScanner();
      onScanRef.current(data);
    });
    return () => subscription.remove();
  }, []);

  const openScanner = () => {
    reset();
    CameraView.launchScanner({ barcodeTypes: ['qr'] }).catch((error: unknown) => {
      // Closing the scanner is not a failure; anything else means this phone can't use it.
      if (!/cancel/i.test(String(error))) setFastScanner(false);
    });
  };

  const reset = () => {
    handled.current = false;
    setOrder(null);
    setProof(null);
    setNumber('');
    setPin('');
    setMessage(null);
  };

  const handOver = async () => {
    if (!proof) return;
    setBusy(true);
    try {
      const allReady = order?.items.filter(i => i.ready && !i.handedOver).map(i => i.id) ?? [];
      const after = await cafeteriaService.handOver(proof, picked.length ? picked : allReady);
      const left = after.items.filter(i => !i.handedOver).length;
      reset();
      setMessage({
        ok: true,
        text: left ? `${after.orderToken}: handed over. ${left} still to come.` : `${after.orderToken}: all handed over.`,
      });
    } catch (error) {
      setMessage({ text: getErrorMessage(error, 'Could not hand over.'), ok: false });
      try {
        show(await cafeteriaService.lookupHandover(proof));
      } catch {
        /* keep what is on screen */
      }
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: string) => setPicked(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

  const closed = order?.status === 'CANCELLED' || order?.status === 'COLLECTED';
  const ready = order?.items.filter(i => i.ready && !i.handedOver) ?? [];
  const cooking = order?.items.filter(i => !i.ready && !i.handedOver) ?? [];
  const given = order?.items.filter(i => i.handedOver) ?? [];

  const group = (title: string, items: HandoverOrder['items'], tone: 'ok' | 'warn' | 'ink3') =>
    items.length > 0 && (
      <View style={styles.group}>
        <AppText variant="label" tone={tone} style={styles.groupTitle}>
          {title}
        </AppText>
        {items.map(item => {
          const canPick = item.ready && !item.handedOver;
          const on = canPick && picked.includes(item.id);
          return (
            <Pressable
              key={item.id}
              disabled={!canPick}
              onPress={() => toggle(item.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: !canPick }}
              style={[styles.row, on && styles.rowOn, !canPick && styles.rowMuted]}
            >
              <View style={styles.quantity}>
                <AppText variant="bodyMedium" tone={canPick ? 'ink' : 'ink3'}>
                  {item.quantity}×
                </AppText>
              </View>
              <AppText variant="bodyMedium" tone={canPick ? 'ink' : 'ink3'} style={styles.flex}>
                {item.name}
              </AppText>
              {canPick && <View style={[styles.box, on && styles.boxOn]}>{on && <Check size={18} color={colors.canvas} />}</View>}
              {item.handedOver && <Check size={18} color={colors.ink4} />}
              {!item.ready && !item.handedOver && <Clock size={18} color={colors.warn} />}
            </Pressable>
          );
        })}
      </View>
    );

  return (
    <View style={[styles.page, { paddingTop: user?.role === 'HANDOVER' ? insets.top : 0 }]}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="heading">{order ? order.orderToken : 'Hand over'}</AppText>
          <AppText variant="caption" tone="ink3">
            {order ? `${order.customer}${order.callNumber != null ? ` · Call ${order.callNumber}` : ''}` : user?.name}
          </AppText>
        </View>
        {order ? (
          <Pressable onPress={reset} accessibilityRole="button" accessibilityLabel="Close order" hitSlop={8} style={styles.iconButton}>
            <X size={20} color={colors.ink} />
          </Pressable>
        ) : (
          user?.role === 'HANDOVER' && (
            <Pressable onPress={() => void logout()} accessibilityRole="button" accessibilityLabel="Sign out" hitSlop={8} style={styles.iconButton}>
              <LogOut size={18} color={colors.ink} />
            </Pressable>
          )
        )}
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {message && (
          <View style={[styles.message, { backgroundColor: message.ok ? colors.okSoft : colors.criticalSoft }]} accessibilityLiveRegion="polite">
            {message.ok ? <CheckCircle2 size={22} color={colors.ok} /> : <AlertCircle size={22} color={colors.critical} />}
            <AppText variant="bodyMedium" tone={message.ok ? 'ok' : 'critical'} style={styles.flex}>
              {message.text}
            </AppText>
          </View>
        )}

        {order ? (
          closed ? (
            <AppText variant="heading" tone="critical" align="center" style={styles.closed}>
              {order.status === 'CANCELLED' ? 'This order was cancelled.' : 'Already handed over.'}
            </AppText>
          ) : (
            <>
              <View style={styles.progress}>
                {order.items.map(item => (
                  <View
                    key={item.id}
                    style={[styles.segment, item.handedOver ? styles.segmentGiven : item.ready ? styles.segmentReady : null]}
                  />
                ))}
              </View>
              {group(ready.length > 1 ? 'Ready to give · tap to pick only some' : 'Ready to give', ready, 'ok')}
              {group('Still cooking', cooking, 'warn')}
              {group('Already given', given, 'ink3')}
            </>
          )
        ) : (
          <>
            <Segmented
              value={typing ? 'type' : 'scan'}
              onChange={value => {
                reset();
                setTyping(value === 'type');
              }}
            />
            {typing ? (
              <View style={styles.form}>
                <Field label="Order number" value={number} onChangeText={setNumber} keyboardType="number-pad" placeholder="147" />
                <Field label="4-digit PIN" value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={4} placeholder="0000" />
                <Button
                  title="Find order"
                  isLoading={busy}
                  disabled={!number.replace(/\D/g, '') || pin.length !== 4}
                  onPress={() => lookup({ orderNumber: Number(number.replace(/\D/g, '')), pin })}
                />
              </View>
            ) : fastScanner ? (
              <Pressable
                onPress={openScanner}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Scan a QR code"
                style={({ pressed }) => [styles.scanButton, pressed && styles.scanPressed]}
              >
                <ScanLine size={64} color={colors.canvas} />
                <AppText variant="heading" tone="onInk">
                  {busy ? 'Finding the order…' : 'Tap to scan'}
                </AppText>
              </Pressable>
            ) : !permission?.granted ? (
              <Card style={styles.form}>
                <AppText variant="body">The camera is needed to scan QR codes.</AppText>
                <Button title="Allow camera" onPress={() => void requestPermission()} style={styles.gap} />
              </Card>
            ) : (
              <>
                <View style={styles.camera}>
                  <CameraView
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    onBarcodeScanned={({ data }) => onScan(data)}
                  />
                  <View style={styles.frame} pointerEvents="none" />
                </View>
                <AppText variant="callout" tone="ink3" align="center" style={styles.gap}>
                  {busy ? 'Finding the order…' : 'Point at the customer’s QR code'}
                </AppText>
                {message && !message.ok && <Button title="Scan again" onPress={reset} style={styles.gap} />}
              </>
            )}
          </>
        )}
      </ScrollView>

      {order && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          {!closed && ready.length > 0 ? (
            <Button
              title={picked.length ? `Hand over ${picked.length} selected` : `Hand over all ready (${ready.length})`}
              onPress={handOver}
              isLoading={busy}
            />
          ) : (
            <Button title="Scan another" onPress={fastScanner && !typing ? openScanner : reset} />
          )}
        </View>
      )}
    </View>
  );
};

/** The two ways of finding an order. */
const Segmented: React.FC<{ value: 'scan' | 'type'; onChange: (value: 'scan' | 'type') => void }> = ({ value, onChange }) => (
  <View style={styles.tabs}>
    {(['scan', 'type'] as const).map(option => (
      <Pressable
        key={option}
        onPress={() => onChange(option)}
        accessibilityRole="tab"
        accessibilityState={{ selected: value === option }}
        style={[styles.tab, value === option && styles.tabOn]}
      >
        <AppText variant="label" tone={value === option ? 'ink' : 'ink3'}>
          {option === 'scan' ? 'Scan QR' : 'Type number'}
        </AppText>
      </Pressable>
    ))}
  </View>
);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: colors.canvas },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.screen, paddingVertical: spacing.md },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xxl },
  message: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: 14, marginBottom: spacing.lg },
  closed: { marginTop: spacing.xxxl },
  progress: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.warnSoft },
  segmentReady: { backgroundColor: colors.ok },
  segmentGiven: { backgroundColor: colors.lineStrong },
  group: { marginTop: spacing.xl, gap: spacing.sm },
  groupTitle: { marginBottom: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  rowOn: { borderColor: colors.ink },
  rowMuted: { backgroundColor: colors.sunken, borderColor: colors.sunken },
  quantity: { minWidth: 28 },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.ink },
  tabs: { flexDirection: 'row', backgroundColor: colors.sunken, borderRadius: 12, padding: 3, marginBottom: spacing.lg },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: 10 },
  tabOn: { backgroundColor: colors.surface },
  form: { marginTop: spacing.sm },
  scanButton: { aspectRatio: 1, borderRadius: 24, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  scanPressed: { opacity: 0.85 },
  camera: { aspectRatio: 0.85, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  frame: { width: '68%', aspectRatio: 1, borderRadius: 24, borderWidth: 3, borderColor: colors.canvas },
  gap: { marginTop: spacing.md },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineStrong,
    backgroundColor: colors.canvas,
  },
});
