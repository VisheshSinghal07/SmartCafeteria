import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Check, Clock, ReceiptText, ShoppingBag } from 'lucide-react-native';
import QRCode from 'react-native-qrcode-svg';
import { MainTabParamList, MenuItem, Order } from '../types';
import { useCartStore } from '../store/cartStore';
import { cafeteriaService } from '../services/cafeteria.service';
import { realtimeEvents, REALTIME_EVENTS } from '../services/realtimeEvents';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { Screen, SectionLabel } from '../components/Screen';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, StepProgress } from '../components/Bits';
import { colors, spacing, Tone } from '../theme';
import { formatCurrency, formatTime, getErrorMessage } from '../lib/format';

const FLOW: Order['status'][] = ['PLACED', 'PREPARING', 'READY', 'COLLECTED'];

const statusLabel: Record<Order['status'], string> = {
  PLACED: 'Pay at counter',
  ACCEPTED: 'Preparing',
  PREPARING: 'Preparing',
  READY: 'Ready to collect',
  COLLECTED: 'Collected',
  CANCELLED: 'Cancelled',
};

const statusTone: Record<Order['status'], Tone> = {
  PLACED: 'warn',
  ACCEPTED: 'warn',
  PREPARING: 'warn',
  READY: 'ok',
  COLLECTED: 'neutral',
  CANCELLED: 'critical',
};

const isActive = (o: Order) => o.status !== 'COLLECTED' && o.status !== 'CANCELLED';

const placedAt = (iso: string) => {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return `${sameDay ? 'Today' : d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${formatTime(d)}`;
};

export const OrdersScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<MainTabParamList, 'Orders'>>();
  const { add } = useCartStore();
  const [latest, setLatest] = useState<Order[]>([]);
  // Older pages are appended on demand; the newest page is refreshed on realtime events.
  const [older, setOlder] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [busyReorder, setBusyReorder] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const orders = [...latest, ...older.filter(o => !latest.some(l => l.id === o.id))];

  const pageRef = useRef(1);
  pageRef.current = page;

  const loadOrders = useCallback(async () => {
    try {
      const first = await cafeteriaService.getMyOrders(1);
      setLatest(first.orders);
      setTotalPages(first.totalPages);
      // Keep any older pages the user has already opened in step with the server too.
      if (pageRef.current > 1) {
        const rest = await Promise.all(
          Array.from({ length: pageRef.current - 1 }, (_, i) => cafeteriaService.getMyOrders(i + 2))
        );
        setOlder(rest.flatMap(r => r.orders));
      }
    } catch {
      /* keep what's on screen */
    } finally {
      setLoaded(true);
    }
  }, []);

  const loadOlder = async () => {
    try {
      const r = await cafeteriaService.getMyOrders(page + 1);
      setOlder(prev => [...prev, ...r.orders]);
      setPage(page + 1);
      setTotalPages(r.totalPages);
    } catch (error) {
      Alert.alert('Could not load older orders', getErrorMessage(error, 'Please try again.'));
    }
  };

  const reorder = async (order: Order) => {
    setBusyReorder(order.id);
    try {
      const lines = await cafeteriaService.getReorderLines(order.id);
      const available = lines.filter(l => l.available);
      const unavailable = lines.filter(l => !l.available);
      available.forEach(l => add(l.menuItem, l.quantity));
      if (available.length === 0) {
        Alert.alert('Nothing to reorder', 'None of the dishes from this order are available right now.');
        return;
      }
      if (unavailable.length > 0) {
        Alert.alert('Some dishes were left out', `Not available right now: ${unavailable.map(l => l.menuItem.name).join(', ')}.`, [
          { text: 'Continue', onPress: () => navigation.navigate('Cart') },
        ]);
        return;
      }
      navigation.navigate('Cart');
    } catch (error) {
      Alert.alert('Could not reorder', getErrorMessage(error, 'Please try again.'));
    } finally {
      setBusyReorder(null);
    }
  };

  useEffect(() => realtimeEvents.on(REALTIME_EVENTS.cafeteriaOrdersChanged, loadOrders), [loadOrders]);
  // The tab stays mounted, so refresh each time it is opened (e.g. straight after placing an order).
  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders])
  );

  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const openCancel = (order: Order) => {
    setCancelError(null);
    setCancelTarget(order);
    // The kitchen may have accepted it since the list was last loaded.
    loadOrders();
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await cafeteriaService.cancelOrder(cancelTarget.id);
      await loadOrders();
      setCancelTarget(null);
    } catch (error) {
      setCancelError(getErrorMessage(error, 'Please try again.'));
      loadOrders();
    } finally {
      setCancelling(false);
    }
  };

  const justPlaced = orders.find(o => o.id === route.params?.placedOrderId && isActive(o));
  const active = orders.filter(o => isActive(o) && o.id !== justPlaced?.id);
  const past = orders.filter(o => !isActive(o));
  const latestStatus = orders.find(o => o.id === cancelTarget?.id)?.status;
  const tooLate = !!latestStatus && latestStatus !== 'PLACED' && latestStatus !== 'CANCELLED';

  if (orders.length === 0) {
    return (
      <Screen topInset title="Orders">
        <EmptyState
          icon={ReceiptText}
          title={loaded ? 'No orders yet' : 'Loading your orders…'}
          description={loaded ? 'Order ahead from the cafeteria and track it here.' : 'One moment.'}
          action={!loaded ? undefined : <Button title="See the menu" variant="secondary" onPress={() => navigation.navigate('Main', { screen: 'CafeteriaTab' })} />}
        />
      </Screen>
    );
  }

  return (
    <Screen topInset title="Orders" bottomSpace={48}>
      <ConfirmSheet
        visible={!!cancelTarget}
        title={tooLate ? 'Too late to cancel' : cancelError ? 'Couldn’t cancel' : 'Cancel this order?'}
        message={
          tooLate
            ? `${cancelTarget?.orderToken ?? 'This order'} is already paid and being prepared. Ask at the counter if you need help.`
            : cancelError ?? `${cancelTarget?.orderToken ?? ''} will be cancelled. This can’t be undone.`
        }
        confirmLabel={tooLate || cancelError ? undefined : 'Yes, cancel order'}
        cancelLabel={tooLate || cancelError ? 'OK' : 'Keep my order'}
        busy={cancelling}
        onConfirm={confirmCancel}
        onClose={() => setCancelTarget(null)}
      />
      {justPlaced && (
        <View style={styles.confirmation}>
          <View style={styles.check}>
            <Check size={22} color={colors.ok} />
          </View>
          <AppText variant="caption" tone="ink3" align="center">
            Order placed · your order number
          </AppText>
          <AppText variant="display" align="center" style={styles.token}>
            {justPlaced.orderToken}
          </AppText>
          <AppText variant="callout" tone="ink2" align="center">
            {justPlaced.pickupTime
              ? `Ready for pickup around ${formatTime(new Date(justPlaced.pickupTime))}`
              : 'We’ll bring it to your table when it’s ready'}
          </AppText>
          <View style={styles.confirmationCard}>
            <OrderCard order={justPlaced} onCancel={openCancel} bare />
          </View>
        </View>
      )}

      {active.length > 0 && (
        <>
          <SectionLabel>In progress</SectionLabel>
          <View style={styles.list}>
            {active.map(order => (
              <OrderCard key={order.id} order={order} onCancel={openCancel} />
            ))}
          </View>
        </>
      )}

      {past.length > 0 && (
        <>
          <SectionLabel>Past orders</SectionLabel>
          <View style={styles.list}>
            {past.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                onReorder={reorder}
                reordering={busyReorder === order.id}
                onOpenDish={item => navigation.navigate('MenuDetail', { item })}
              />
            ))}
          </View>
          {page < totalPages && <Button title="Show older orders" variant="secondary" onPress={loadOlder} style={styles.older} />}
        </>
      )}
    </Screen>
  );
};

interface OrderCardProps {
  order: Order;
  onCancel?: (order: Order) => void;
  onReorder?: (order: Order) => void;
  reordering?: boolean;
  /** Opens a dish from the order (collected orders link to its page so it can be rated). */
  onOpenDish?: (item: MenuItem) => void;
  bare?: boolean;
}

const OrderCard: React.FC<OrderCardProps> = ({ order, onCancel, onReorder, reordering, onOpenDish, bare }) => {
  const step = FLOW.indexOf(order.status === 'ACCEPTED' ? 'PREPARING' : order.status);
  // Once some dishes are ready or given, show where each one stands.
  const lines = order.orderItems ?? [];
  const split = isActive(order) && lines.some(l => l.readyAt) && lines.some(l => !l.readyAt || l.handedOverAt);
  const collected = lines.filter(l => l.handedOverAt);
  const groups = [
    { title: 'Ready to collect', tone: 'ok' as const, Icon: ShoppingBag, lines: lines.filter(l => l.readyAt && !l.handedOverAt) },
    { title: 'Still cooking', tone: 'warn' as const, Icon: Clock, lines: lines.filter(l => !l.readyAt && !l.handedOverAt) },
    { title: 'Collected', tone: 'ink3' as const, Icon: Check, lines: collected },
  ].filter(g => g.lines.length > 0);
  const content = (
    <>
      <View style={styles.header}>
        {/* flex: 1 so long details (table number, pickup time) wrap inside the card instead of pushing the badge out */}
        <View style={styles.flex}>
          <AppText variant="heading">{order.orderToken}</AppText>
          <AppText variant="caption" tone="ink3" style={styles.meta}>
            {placedAt(order.createdAt)} · {order.orderType === 'PICKUP' ? 'Pick up' : `Dine in${order.tableNumber ? ` · table ${order.tableNumber}` : ''}`}
          </AppText>
          {isActive(order) && order.orderType === 'PICKUP' && order.pickupTime && (
            <AppText variant="caption" tone="ink3" style={styles.meta}>
              Pickup around {formatTime(new Date(order.pickupTime))}
            </AppText>
          )}
        </View>
        <StatusBadge label={split && order.status === 'READY' ? 'Partly ready' : split && collected.length > 0 ? 'Partly collected' : statusLabel[order.status]} tone={statusTone[order.status]} />
      </View>

      {isActive(order) && step >= 0 && (
        <View style={styles.progress}>
          <StepProgress steps={FLOW.length} current={step} />
          <View style={styles.progressLabels}>
            {['Pay', 'Preparing', 'Ready', 'Collected'].map((label, i) => (
              <AppText key={label} variant="micro" tone={i === step ? 'ink' : 'ink4'}>
                {label}
              </AppText>
            ))}
          </View>
        </View>
      )}

      {split && (
        <View style={styles.split}>
          <AppText variant="label" tone="ink2">
            {collected.length} of {lines.length} collected
          </AppText>
          <View style={styles.segments}>
            {lines.map(l => (
              <View key={l.id} style={[styles.segment, l.handedOverAt ? styles.segmentDone : l.readyAt ? styles.segmentReady : null]} />
            ))}
          </View>
          {groups.map(({ title, tone, Icon, lines: items }) => (
            <View key={title} style={[styles.groupBox, tone === 'ok' && styles.groupReady, tone === 'warn' && styles.groupCooking]}>
              <View style={styles.groupHeader}>
                <Icon size={16} color={colors[tone]} />
                <AppText variant="label" tone={tone}>
                  {title}
                </AppText>
              </View>
              {items.map(line => (
                <AppText key={line.id} variant="bodyMedium" tone={tone === 'ink3' ? 'ink3' : 'ink'}>
                  {line.quantity}× {line.menuItem.name}
                </AppText>
              ))}
            </View>
          ))}
        </View>
      )}

      {order.status === 'READY' && order.pickupPin && (
        <View style={styles.pinBox} accessible accessibilityLabel={`Pickup PIN ${order.pickupPin.split('').join(' ')}`}>
          {order.handoverCode && (
            <View style={styles.qr} accessible accessibilityLabel="QR code to show at the counter">
              {/* Low error correction means bigger squares, which scanners read faster. */}
              <QRCode value={order.handoverCode} size={220} ecl="L" />
            </View>
          )}
          <AppText variant="caption" tone="ink2">
            Show this code, or tell this PIN, at the counter
          </AppText>
          <AppText variant="display" style={styles.pin}>
            {order.pickupPin}
          </AppText>
        </View>
      )}

      {order.status === 'PLACED' && (
        <View style={styles.payBox}>
          <AppText variant="bodyMedium" tone="warn">
            Pay {formatCurrency(order.totalAmount)} at the counter
          </AppText>
          <AppText variant="caption" tone="ink2">
            Show order {order.orderToken}. We start cooking once it’s paid, and you can cancel until then.
          </AppText>
        </View>
      )}
      {isActive(order) && order.status !== 'PLACED' && order.status !== 'READY' && (
        <AppText variant="caption" tone="ink3" style={styles.note}>
          Paid and being prepared, so it can’t be cancelled.
        </AppText>
      )}

      {order.status === 'CANCELLED' && order.cancelledBy && (
        <View style={styles.cancelBox}>
          <AppText variant="label" tone="critical">
            {order.cancelledBy === 'COUNTER' ? 'Cancelled by the counter' : 'Cancelled by you'}
          </AppText>
          {order.cancelReason && (
            <AppText variant="callout" tone="ink2">
              {order.cancelReason}
            </AppText>
          )}
        </View>
      )}

      <View style={styles.items}>
        {!split && order.orderItems?.map(line => (
          <Pressable
            key={line.id}
            style={styles.itemRow}
            disabled={!onOpenDish || order.status !== 'COLLECTED'}
            onPress={() => onOpenDish?.(line.menuItem)}
            accessibilityRole={order.status === 'COLLECTED' ? 'button' : undefined}
            accessibilityHint={order.status === 'COLLECTED' ? 'Opens the dish so you can rate it' : undefined}
          >
            <AppText variant="callout" tone="ink2" style={styles.flex}>
              {line.quantity}× {line.menuItem.name}
            </AppText>
            <AppText variant="callout" tone="ink3">
              {formatCurrency(line.unitPrice * line.quantity)}
            </AppText>
          </Pressable>
        ))}
      </View>

      {!!order.removedItems?.length && (
        <View style={styles.cancelBox}>
          <AppText variant="label" tone="critical">
            Cancelled by the counter
          </AppText>
          {order.removedItems.map((dish, index) => (
            <View key={index}>
              <AppText variant="callout" tone="ink2">
                {dish.quantity}× {dish.name} · {formatCurrency(dish.amount)}
              </AppText>
              <AppText variant="caption" tone="ink3">
                {dish.reason}
              </AppText>
            </View>
          ))}
        </View>
      )}

      {order.note && (
        <AppText variant="caption" tone="ink3" style={styles.note}>
          “{order.note}”
        </AppText>
      )}

      <View style={styles.totalRow}>
        <AppText variant="label" tone="ink3">
          Total
        </AppText>
        <AppText variant="bodyMedium">{formatCurrency(order.totalAmount)}</AppText>
      </View>

      {order.status === 'COLLECTED' && onOpenDish && (
        <AppText variant="caption" tone="ink3" style={styles.note}>
          Tap a dish to rate it.
        </AppText>
      )}

      {onReorder && (
        <Button title="Order again" variant="secondary" onPress={() => onReorder(order)} isLoading={reordering} style={styles.cancel} />
      )}

      {onCancel && order.status === 'PLACED' && (
        <Button title="Cancel order" variant="secondary" onPress={() => onCancel(order)} style={styles.cancel} />
      )}
    </>
  );

  return bare ? <View>{content}</View> : <Card>{content}</Card>;
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  confirmation: { alignItems: 'stretch', marginBottom: spacing.lg },
  check: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.okSoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  token: { fontSize: 52, lineHeight: 58, marginVertical: spacing.sm },
  confirmationCard: {
    marginTop: spacing.xxl,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
  },
  list: { gap: spacing.md },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.md },
  meta: { marginTop: 2 },
  progress: { marginTop: spacing.lg },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  items: { marginTop: spacing.lg, gap: 6 },
  itemRow: { flexDirection: 'row', gap: spacing.md },
  note: { marginTop: spacing.sm },
  cancel: { marginTop: spacing.md },
  cancelBox: { marginTop: spacing.md, padding: spacing.md, gap: 2, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sunken },
  pinBox: { marginTop: spacing.lg, alignItems: 'center', paddingVertical: spacing.md, borderRadius: 12, backgroundColor: colors.okSoft },
  pin: { fontSize: 44, lineHeight: 52, letterSpacing: 10 },
  older: { marginTop: spacing.lg },
  payBox: { marginTop: spacing.lg, padding: spacing.md, gap: 2, borderRadius: 12, backgroundColor: colors.warnSoft },
  split: { marginTop: spacing.lg, gap: spacing.sm },
  segments: { flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.warnSoft },
  segmentReady: { backgroundColor: colors.ok },
  segmentDone: { backgroundColor: colors.lineStrong },
  groupBox: { padding: spacing.md, gap: 4, borderRadius: 12, backgroundColor: colors.sunken },
  groupReady: { backgroundColor: colors.okSoft },
  groupCooking: { backgroundColor: colors.warnSoft },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  qr: { padding: spacing.md, marginBottom: spacing.sm, borderRadius: 8, backgroundColor: colors.surface },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineStrong,
  },
});
