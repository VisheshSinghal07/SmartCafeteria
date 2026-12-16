import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Bell, UtensilsCrossed, LucideIcon } from 'lucide-react-native';
import { useAuthStore } from '../store/authStore';
import { cafeteriaService } from '../services/cafeteria.service';
import { useCampusStore } from '../store/campusStore';
import { realtimeEvents, REALTIME_EVENTS } from '../services/realtimeEvents';
import { MenuItem, Order } from '../types';
import { AppText } from '../components/AppText';
import { Card } from '../components/Card';
import { Screen, SectionLabel } from '../components/Screen';
import { StatusBadge } from '../components/StatusBadge';
import { VegMark } from '../components/Bits';
import { colors, radius, spacing } from '../theme';
import { firstName, formatCurrency, greeting, initials } from '../lib/format';

interface Action {
  title: string;
  caption: string;
  icon: LucideIcon;
  onPress: () => void;
}

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const user = useAuthStore(state => state.user);
  const unread = useCampusStore(state => state.unreadNotifications);
  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);

  const loadOrders = useCallback(() => {
    cafeteriaService.getMyOrders().then(r => setOrders(r.orders)).catch(() => undefined);
  }, []);
  const loadMenu = useCallback(() => {
    cafeteriaService.getMenu().then(setMenu).catch(() => undefined);
  }, []);

  useEffect(() => {
    loadOrders();
    loadMenu();
    const offOrders = realtimeEvents.on(REALTIME_EVENTS.cafeteriaOrdersChanged, loadOrders);
    const offMenu = realtimeEvents.on(REALTIME_EVENTS.cafeteriaMenuChanged, loadMenu);
    return () => {
      offOrders();
      offMenu();
    };
  }, [loadOrders, loadMenu]);

  const activeOrder = orders.find(o => o.status !== 'COLLECTED' && o.status !== 'CANCELLED');
  const todaysPicks = menu.filter(m => m.isAvailable && m.category === 'LUNCH');
  const today = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

  const actions: Action[] = [
    { title: 'Order food', caption: 'Skip the queue', icon: UtensilsCrossed, onPress: () => navigation.navigate('CafeteriaTab') },
  ];

  return (
    <Screen
      topInset
      eyebrow={today}
      title={`${greeting()},\n${firstName(user?.name) || 'there'}`}
      headerRight={
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => navigation.navigate('Notifications')}
            accessibilityRole="button"
            accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            style={styles.avatar}
          >
            <Bell size={18} color={colors.ink} strokeWidth={1.75} />
            {unread > 0 && <View style={styles.badge} />}
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('ProfileTab')}
            accessibilityRole="button"
            accessibilityLabel="Your profile"
            style={styles.avatar}
          >
            <AppText variant="label">{initials(user?.name)}</AppText>
          </Pressable>
        </View>
      }
    >
      <View style={styles.grid}>
        {actions.map(action => {
          const Icon = action.icon;
          return (
            <Card key={action.title} onPress={action.onPress} style={styles.action} accessibilityLabel={action.title}>
              <Icon size={22} color={colors.ink} strokeWidth={1.6} />
              <View style={styles.actionText}>
                <AppText variant="subheading">{action.title}</AppText>
                <AppText variant="caption" tone="ink3">
                  {action.caption}
                </AppText>
              </View>
            </Card>
          );
        })}
      </View>

      <SectionLabel>Right now</SectionLabel>
      <View style={styles.stack}>
        {activeOrder && (
          <Card onPress={() => navigation.navigate('Orders')}>
            <View style={styles.rowBetween}>
              <AppText variant="caption" tone="ink3">
                Your order
              </AppText>
              <StatusBadge label={activeOrder.status === 'READY' ? 'Ready' : 'Being prepared'} tone={activeOrder.status === 'READY' ? 'ok' : 'warn'} />
            </View>
            <AppText variant="heading" style={styles.cardTitle}>
              {activeOrder.orderToken}
            </AppText>
            <AppText variant="callout" tone="ink3">
              {activeOrder.orderItems?.map(i => `${i.quantity}× ${i.menuItem.name}`).join(', ')}
            </AppText>
          </Card>
        )}

        {!activeOrder && (
          <Card onPress={() => navigation.navigate('CafeteriaTab')}>
            <AppText variant="callout" tone="ink3">
              No active order. Browse the menu to place one.
            </AppText>
          </Card>
        )}
      </View>

      <SectionLabel
        action={
          <Pressable onPress={() => navigation.navigate('CafeteriaTab')} hitSlop={8} accessibilityRole="button">
            <AppText variant="label">Full menu</AppText>
          </Pressable>
        }
      >
        Lunch today
      </SectionLabel>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.menuRow}>
        {todaysPicks.map(item => (
          <Card key={item.id} onPress={() => navigation.navigate('MenuDetail', { item })} style={styles.menuCard}>
            <VegMark isVeg={item.isVeg} />
            <AppText variant="subheading" style={styles.menuName} numberOfLines={2}>
              {item.name}
            </AppText>
            <AppText variant="callout" tone="ink2">
              {formatCurrency(item.price)}
            </AppText>
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', gap: spacing.sm },
  badge: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.critical },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  action: { width: '47.8%', minHeight: 124, justifyContent: 'space-between' },
  actionText: { gap: 2 },
  stack: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { marginTop: spacing.sm, marginBottom: 2 },
  bleed: { marginHorizontal: -spacing.screen },
  menuRow: { paddingHorizontal: spacing.screen, gap: spacing.md },
  menuCard: { width: 150, minHeight: 132, justifyContent: 'space-between', borderRadius: radius.lg },
  menuName: { marginTop: spacing.md },
});
