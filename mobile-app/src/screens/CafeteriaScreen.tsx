import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bell, ChevronRight, Search, SlidersHorizontal, Soup } from 'lucide-react-native';
import { cafeteriaService } from '../services/cafeteria.service';
import { realtimeEvents, REALTIME_EVENTS } from '../services/realtimeEvents';
import { useLiveRefresh } from '../services/useLiveRefresh';
import { MenuCategory, MenuItem, Order, RootStackParamList } from '../types';
import { useCartStore, maxQuantityFor } from '../store/cartStore';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { activeFilterCount, Allergen, FoodFilters, MenuFilterSheet, NO_FILTERS } from '../components/MenuFilterSheet';
import { isKitchenOpenAt, kitchenHoursLabel, useCampusStore } from '../store/campusStore';
import { Screen } from '../components/Screen';
import { EmptyState, Stepper, VegMark } from '../components/Bits';
import { colors, radius, spacing } from '../theme';
import { formatCurrency, humanize } from '../lib/format';

/** Orders still on their way to the student, with the wording shown on the status strip. */
const IN_PROGRESS: Partial<Record<Order['status'], string>> = {
  PLACED: 'Pay at counter',
  ACCEPTED: 'Preparing',
  PREPARING: 'Preparing',
  READY: 'Ready to collect',
};

type CategoryFilter = 'ALL' | MenuCategory;
// "nuts" also covers the specific nuts staff tend to list (peanuts, walnuts, cashew…).
const ALLERGEN_GROUPS: Record<Allergen, string[]> = {
  dairy: ['dairy'],
  nuts: ['nuts', 'peanuts', 'walnuts', 'cashew', 'almonds'],
  gluten: ['gluten'],
};

const CATEGORIES: CategoryFilter[] = ['ALL', 'BREAKFAST', 'LUNCH', 'SNACKS', 'BEVERAGES', 'DESSERTS', 'SPECIAL'];

export const CafeteriaScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { lines, add, setQuantity } = useCartStore();
  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<FoodFilters>(NO_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const latestRequest = useRef(0);
  const campus = useCampusStore(state => state.settings);
  const unread = useCampusStore(state => state.unreadNotifications);
  const [orders, setOrders] = useState<Order[]>([]);
  const loadOrders = useCallback(() => {
    cafeteriaService.getMyOrders().then(r => setOrders(r.orders)).catch(() => undefined);
  }, []);
  useEffect(() => {
    loadOrders();
    return realtimeEvents.on(REALTIME_EVENTS.cafeteriaOrdersChanged, loadOrders);
  }, [loadOrders]);
  const activeOrders = orders.filter(o => IN_PROGRESS[o.status]);
  // A ready order matters most; otherwise show the newest.
  const current = activeOrders.find(o => o.status === 'READY') ?? activeOrders[0];
  useLiveRefresh(activeOrders.length > 0);
  const hours = kitchenHoursLabel(campus);
  const kitchenOpen = isKitchenOpenAt(campus, new Date());

  const loadMenu = useCallback(async () => {
    // Responses can arrive out of order while typing; only the newest request may update the list.
    const request = ++latestRequest.current;
    try {
      const result = await cafeteriaService.getMenu({
        search,
        sort: filters.sort,
        vegOnly: filters.vegOnly,
        excludeAllergens: filters.avoid.flatMap(a => ALLERGEN_GROUPS[a]),
      });
      if (request !== latestRequest.current) return;
      setMenu(result);
      setFailed(false);
    } catch {
      /* keep the last known menu on screen */
      if (request === latestRequest.current) setFailed(true);
    } finally {
      if (request === latestRequest.current) setLoaded(true);
    }
  }, [search, filters]);

  // Debounced so typing in the search box doesn't fire a request per keystroke.
  useEffect(() => {
    const handle = setTimeout(loadMenu, search ? 300 : 0);
    return () => clearTimeout(handle);
  }, [loadMenu, search]);

  // Menu edits, sell-outs and new ratings arrive live — no pull-to-refresh needed.
  useEffect(() => realtimeEvents.on(REALTIME_EVENTS.cafeteriaMenuChanged, loadMenu), [loadMenu]);

  const items = menu.filter(item => {
    if (category !== 'ALL' && item.category !== category) return false;
    return true;
  }).sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable));

  const filterCount = activeFilterCount(filters);
  const narrowed = filterCount > 0 || category !== 'ALL' || !!search;
  const clearAll = () => {
    setFilters(NO_FILTERS);
    setCategory('ALL');
    setSearch('');
  };

  const quantityOf = (id: string) => lines.find(l => l.item.id === id)?.quantity ?? 0;

  return (
    <View style={styles.flex}>
      <Screen
        topInset
        title="Cafeteria"
        subtitle={hours ? `Kitchen ${kitchenOpen ? 'open' : 'closed'} · ${hours}` : 'Order ahead and skip the queue'}
        bottomSpace={32}
        headerRight={
          <Pressable
            onPress={() => navigation.navigate('Notifications')}
            accessibilityRole="button"
            accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            style={styles.bellButton}
          >
            <Bell size={20} color={colors.ink} strokeWidth={1.75} />
            {unread > 0 && <View style={styles.badge} />}
          </Pressable>
        }
      >
        {current && (
          <Pressable
            onPress={() => (navigation as any).navigate('Orders')}
            accessibilityRole="button"
            accessibilityLabel={`Order ${current.orderToken}, ${IN_PROGRESS[current.status]}. View orders`}
            style={[styles.orderStrip, current.status === 'READY' && styles.orderStripReady]}
          >
            <AppText variant="label" style={styles.stripText} numberOfLines={1}>
              {current.orderToken} · {IN_PROGRESS[current.status]}
              {activeOrders.length > 1 ? `  (+${activeOrders.length - 1} more)` : ''}
            </AppText>
            <ChevronRight size={18} color={colors.ink} />
          </Pressable>
        )}

        <View style={styles.searchRow}>
          <View style={styles.searchField}>
            <Field
              placeholder="Search dishes"
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Search the menu"
              leading={<Search size={18} color={colors.ink3} />}
            />
          </View>
          <Pressable
            onPress={() => setFiltersOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={filterCount ? `Filters, ${filterCount} on` : 'Filters'}
            style={[styles.filterButton, filterCount > 0 && styles.filterButtonOn]}
          >
            <SlidersHorizontal size={20} color={filterCount > 0 ? colors.onInk : colors.ink} strokeWidth={1.75} />
            {filterCount > 0 && (
              <AppText variant="label" tone="onInk">
                {filterCount}
              </AppText>
            )}
          </Pressable>
        </View>

        <View style={styles.filters}>
          <Chips
            value={category}
            onChange={setCategory}
            options={CATEGORIES.map(c => ({ value: c, label: c === 'ALL' ? 'Everything' : humanize(c) }))}
          />
        </View>

        {items.length === 0 ? (
          <EmptyState
            icon={Soup}
            title={!loaded ? 'Loading the menu…' : failed ? 'Couldn’t load the menu' : 'Nothing matches'}
            description={
              !loaded ? 'One moment.' : failed ? 'Check your connection and try again.' : 'Try another category or filter.'
            }
            action={
              !loaded ? undefined : failed ? (
                <Button title="Try again" variant="secondary" onPress={loadMenu} />
              ) : narrowed ? (
                <Button title="Clear filters" variant="secondary" onPress={clearAll} />
              ) : undefined
            }
          />
        ) : (
          <View style={styles.menu}>
            {items.map((item, index) => (
              <MenuRow
                key={item.id}
                item={item}
                last={index === items.length - 1}
                quantity={quantityOf(item.id)}
                onOpen={() => navigation.navigate('MenuDetail', { item })}
                onAdd={() => add(item)}
                onChangeQuantity={q => setQuantity(item.id, q)}
              />
            ))}
          </View>
        )}
      </Screen>

      <MenuFilterSheet
        visible={filtersOpen}
        filters={filters}
        resultCount={items.length}
        onChange={setFilters}
        onClose={() => setFiltersOpen(false)}
      />
    </View>
  );
};

interface MenuRowProps {
  item: MenuItem;
  quantity: number;
  last: boolean;
  onOpen: () => void;
  onAdd: () => void;
  onChangeQuantity: (quantity: number) => void;
}

const MenuRow: React.FC<MenuRowProps> = ({ item, quantity, last, onOpen, onAdd, onChangeQuantity }) => (
  <Pressable
    onPress={onOpen}
    disabled={!item.isAvailable}
    accessibilityRole="button"
    accessibilityLabel={`${item.name}, ${formatCurrency(item.price)}${item.isAvailable ? '' : ', sold out'}`}
    style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.rowPressed]}
  >
    <View style={[styles.rowText, !item.isAvailable && styles.soldOut]}>
      <View style={styles.nameRow}>
        <VegMark isVeg={item.isVeg} />
        <AppText variant="subheading" style={styles.name}>
          {item.name}
        </AppText>
      </View>
      {item.description && (
        <AppText variant="caption" tone="ink3" numberOfLines={2} style={styles.description}>
          {item.description}
        </AppText>
      )}
      <AppText variant="bodyMedium" style={styles.price}>
        {formatCurrency(item.price)}
        {item.calories != null && (
          <AppText variant="caption" tone="ink3">
            {`  ·  ${item.calories} kcal`}
          </AppText>
        )}
      </AppText>
      {item.isAvailable && item.stock != null && item.stock <= 5 && (
        <AppText variant="caption" tone="warn" style={styles.allergens}>
          {`Only ${item.stock} left`}
        </AppText>
      )}
      {!!item.allergens?.length && (
        <AppText variant="caption" tone="ink3" numberOfLines={1} style={styles.allergens}>
          {`Contains ${item.allergens.join(', ')}`}
        </AppText>
      )}
    </View>

    {item.imageUrl && (
      <Image
        source={{ uri: item.imageUrl }}
        accessibilityIgnoresInvertColors
        style={[styles.thumb, !item.isAvailable && styles.soldOut]}
      />
    )}

    <View style={styles.rowAction}>
      {!item.isAvailable ? (
        <AppText variant="label" tone="ink3">
          Sold out
        </AppText>
      ) : quantity > 0 ? (
        <Stepper compact max={maxQuantityFor(item)} value={quantity} onChange={onChangeQuantity} />
      ) : (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={`Add ${item.name}`}
          style={({ pressed }) => [styles.addButton, pressed && { backgroundColor: colors.sunken }]}
        >
          <AppText variant="label">Add</AppText>
        </Pressable>
      )}
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.canvas },
  badge: { position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.critical },
  orderStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.sunken,
  },
  orderStripReady: { backgroundColor: colors.okSoft, borderColor: colors.ok },
  stripText: { flex: 1 },
  bellButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  searchField: { flex: 1 },
  filterButton: {
    minWidth: 50,
    height: 50,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  filterButtonOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  filters: { marginBottom: spacing.xl },
  menu: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.lineStrong },
  rowPressed: { backgroundColor: colors.canvas },
  rowText: { flex: 1 },
  thumb: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.sunken },
  soldOut: { opacity: 0.45 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1 },
  description: { marginTop: 4 },
  price: { marginTop: spacing.sm },
  allergens: { marginTop: spacing.xs },
  rowAction: { minWidth: 72, alignItems: 'flex-end' },
  addButton: {
    height: 34,
    paddingHorizontal: 16,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    justifyContent: 'center',
  },
});
