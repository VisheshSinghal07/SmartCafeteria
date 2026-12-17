import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChefHat, ChevronsUpDown, Plus, Printer, Search, Soup, Star, X } from 'lucide-react';
import { cafeteriaService, MenuItemInput, OrderSearch } from '../services/cafeteria.service';
import { REALTIME_EVENTS } from '../services/socket';
import { CafeteriaStats, CampusSettings, CounterPaymentMethod, MenuCategory, MenuItem, MenuReview, Order, OrderStatus } from '../types';
import { settingsService } from '../services/settings.service';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input, Select, Textarea } from '../components/ui/Field';
import { Modal, ConfirmDialog } from '../components/ui/Modal';
import { Segmented, Tabs } from '../components/ui/Tabs';
import { Table, THead, TBody, TR, TH, TD } from '../components/ui/Table';
import { EmptyState, Skeleton, SkeletonRows } from '../components/ui/Feedback';
import { toast } from '../components/ui/Toast';
import { playChime } from '../lib/chime';
import { SoundControl, useSoundSetting } from '../components/common/SoundControl';
import { orderLabel, orderNextAction, orderTone } from '../lib/status';
import { cn, formatCurrency, formatDate, formatTime, getErrorMessage, humanize, timeAgo } from '../lib/utils';
import { CafeteriaCounter } from '../components/CafeteriaCounter';
import { RecentCafeteriaOrders } from '../components/RecentCafeteriaOrders';
import { printKitchenReceipt } from '../lib/kitchenReceipt';
import { PayButtons } from '../components/PayButtons';

type Section = 'live' | 'counter' | 'history' | 'menu';

const categories: MenuCategory[] = ['BREAKFAST', 'LUNCH', 'SNACKS', 'BEVERAGES', 'DESSERTS', 'SPECIAL'];

const columns: { title: string; statuses: OrderStatus[]; empty: string }[] = [
  { title: 'Pay at counter', statuses: ['PLACED'], empty: 'No orders waiting to be paid.' },
  { title: 'Preparing', statuses: ['ACCEPTED', 'PREPARING'], empty: 'Nothing on the stove.' },
  { title: 'Ready', statuses: ['READY'], empty: 'Nothing waiting at the counter.' },
];

/** A partly ready order sits in both columns: its ready dishes under Ready, the rest still under Preparing. */
const inColumn = (order: Order, column: (typeof columns)[number]) => {
  if (column.title !== 'Preparing' || order.status !== 'READY') return column.statuses.includes(order.status);
  const lines = order.orderItems ?? [];
  // No ticks at all means an older order that is wholly ready.
  return lines.some(i => i.readyAt) && lines.some(i => !i.readyAt && !i.handedOverAt);
};

type HistoryRange = 'ALL' | 'TODAY' | 'WEEK' | 'CUSTOM';

/** A date as the date inputs want it, on this computer's clock. */
const dayValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const duration = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);

type MenuSortKey = 'name' | 'price' | 'stock' | 'status';

interface MenuForm {
  id?: string;
  name: string;
  description: string;
  category: MenuCategory;
  price: string;
  isVeg: boolean;
  spiceLevel: string;
  // First photo is the cover; the rest form the gallery.
  photos: string[];
  stock: string;
  servingSize: string;
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
  fiberG: string;
  sugarG: string;
  sodiumMg: string;
  ingredients: string;
  allergens: string;
}

const emptyForm: MenuForm = {
  name: '',
  description: '',
  category: 'LUNCH',
  price: '',
  isVeg: true,
  spiceLevel: '0',
  photos: [],
  stock: '',
  servingSize: '',
  calories: '',
  proteinG: '',
  carbsG: '',
  fatG: '',
  fiberG: '',
  sugarG: '',
  sodiumMg: '',
  ingredients: '',
  allergens: '',
};

const nutritionInputs: { key: 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG' | 'sugarG' | 'sodiumMg'; label: string }[] = [
  { key: 'calories', label: 'Calories (kcal)' },
  { key: 'proteinG', label: 'Protein (g)' },
  { key: 'carbsG', label: 'Carbs (g)' },
  { key: 'fatG', label: 'Fat (g)' },
  { key: 'fiberG', label: 'Fiber (g)' },
  { key: 'sugarG', label: 'Sugar (g)' },
  { key: 'sodiumMg', label: 'Sodium (mg)' },
];

const toList = (value: string) =>
  value
    .split(',')
    .map(v => v.trim())
    .filter(Boolean);

const toNumber = (value: string) => (value.trim() === '' ? undefined : Number(value));

const formFromItem = (item: MenuItem): MenuForm => ({
  id: item.id,
  name: item.name,
  description: item.description ?? '',
  category: item.category,
  price: String(item.price),
  isVeg: item.isVeg,
  spiceLevel: String(item.spiceLevel),
  photos: [...(item.imageUrl ? [item.imageUrl] : []), ...(item.galleryUrls ?? [])],
  stock: item.stock != null ? String(item.stock) : '',
  servingSize: item.servingSize ?? '',
  calories: item.calories != null ? String(item.calories) : '',
  proteinG: item.proteinG != null ? String(item.proteinG) : '',
  carbsG: item.carbsG != null ? String(item.carbsG) : '',
  fatG: item.fatG != null ? String(item.fatG) : '',
  fiberG: item.fiberG != null ? String(item.fiberG) : '',
  sugarG: item.sugarG != null ? String(item.sugarG) : '',
  sodiumMg: item.sodiumMg != null ? String(item.sodiumMg) : '',
  ingredients: (item.ingredients ?? []).join(', '),
  allergens: (item.allergens ?? []).join(', '),
});

const VegMark: React.FC<{ isVeg: boolean }> = ({ isVeg }) => (
  <span
    title={isVeg ? 'Vegetarian' : 'Non-vegetarian'}
    className={cn(
      'inline-flex w-3.5 h-3.5 items-center justify-center rounded-[3px] border shrink-0',
      isVeg ? 'border-ok' : 'border-critical'
    )}
  >
    <span className={cn('w-1.5 h-1.5 rounded-full', isVeg ? 'bg-ok' : 'bg-critical')} />
  </span>
);

export const CafeteriaPage: React.FC = () => {
  const [section, setSection] = useState<Section>('live');
  const [orders, setOrders] = useState<Order[]>([]);
  const [lastBill, setLastBill] = useState<Order | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[] | null>(null);
  const [recentUnavailable, setRecentUnavailable] = useState(false);
  const recentRequest = useRef(0);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  // Set when only one dish of the order is being cancelled.
  const [cancelDish, setCancelDish] = useState<{ id: string; name: string; amount: number } | null>(null);
  // The one order on the board whose customer and price details are showing.
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  // 'ALL' shows the board side by side; a stage title shows only that stage, full width.
  const [stage, setStage] = useState('ALL');
  // Oldest first by default, the order the kitchen should cook in. Remembered on this computer.
  const [newestFirst, setNewestFirst] = useState(() => localStorage.getItem('order-sort') === 'newest');
  const [collectTarget, setCollectTarget] = useState<Order | null>(null);
  const [collectToken, setCollectToken] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MenuCategory>('ALL');
  const [form, setForm] = useState<MenuForm | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState<CafeteriaStats | null>(null);
  const [menuView, setMenuView] = useState<'all' | 'soldout' | 'removed'>('all');
  const showRemoved = menuView === 'removed';
  const [removeTarget, setRemoveTarget] = useState<MenuItem | null>(null);
  const [reviewsFor, setReviewsFor] = useState<MenuItem | null>(null);
  const [reviews, setReviews] = useState<MenuReview[] | null>(null);
  const [settings, setSettings] = useState<CampusSettings | null>(null);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuSort, setMenuSort] = useState<{ by: MenuSortKey; descending: boolean }>({ by: 'name', descending: false });

  // History is queried on the server (search, status, dates, paging) rather than filtered from the live list.
  const [historyStatus, setHistoryStatus] = useState<'ALL' | Exclude<OrderStatus, 'PLACED'>>('ALL');
  const [historySearch, setHistorySearch] = useState('');
  const [historyFrom, setHistoryFrom] = useState('');
  const [historyTo, setHistoryTo] = useState('');
  const [historyRange, setHistoryRange] = useState<HistoryRange>('ALL');
  const [historyPage, setHistoryPage] = useState(1);
  const [history, setHistory] = useState<{ orders: Order[]; total: number; totalPages: number } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const historyRequest = useRef(0);

  const loadStats = useCallback(async () => {
    try {
      setStats(await cafeteriaService.getStats());
    } catch {
      /* the board works without the summary */
    }
  }, []);

  const loadMenu = useCallback(async () => {
    try {
      setMenu(await cafeteriaService.getMenu({ includeArchived: showRemoved }));
    } catch {
      /* keep last known menu */
    }
  }, [showRemoved]);

  const loadSettings = useCallback(() => {
    settingsService
      .get()
      .then(setSettings)
      .catch(() => undefined);
  }, []);

  const loadReviews = useCallback(async (item: MenuItem) => {
    try {
      setReviews(await cafeteriaService.getReviews(item.id));
    } catch {
      /* keep what is shown */
    }
  }, []);

  // Bumped on menu changes so an open reviews dialog refetches.
  const [reviewsVersion, setReviewsVersion] = useState(0);
  useEffect(() => {
    if (reviewsFor) loadReviews(reviewsFor);
    else setReviews(null);
  }, [reviewsFor, reviewsVersion, loadReviews]);

  // Bumped whenever orders change so the History tab refetches its current query.
  const [historyVersion, setHistoryVersion] = useState(0);

  const loadRecentOrders = useCallback(async () => {
    const request = ++recentRequest.current;
    try {
      const result = await cafeteriaService.searchOrders({ limit: 10 });
      if (request !== recentRequest.current) return;
      setRecentOrders(result.orders);
      setRecentUnavailable(false);
    } catch {
      if (request === recentRequest.current) setRecentUnavailable(true);
    }
  }, []);

  useEffect(() => {
    if (section !== 'counter') return;
    void loadRecentOrders();
    const interval = setInterval(loadRecentOrders, 20000);
    window.addEventListener(REALTIME_EVENTS.cafeteriaOrdersChanged, loadRecentOrders);
    return () => {
      clearInterval(interval);
      window.removeEventListener(REALTIME_EVENTS.cafeteriaOrdersChanged, loadRecentOrders);
    };
  }, [section, loadRecentOrders]);

  // A chime for each new order that needs approval. Orders already there when the page opens stay quiet.
  const [sound, setSound] = useSoundSetting();
  const seenOrders = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (loading) return;
    const waiting = orders.filter(o => o.status === 'PLACED').map(o => o.id);
    const isNew = !!seenOrders.current && waiting.some(id => !seenOrders.current!.has(id));
    seenOrders.current = new Set([...(seenOrders.current ?? []), ...waiting]);
    if (isNew && !sound.muted) playChime(sound.volume);
  }, [orders, loading, sound]);
  const loadOrders = useCallback(async () => {
    try {
      setOrders(await cafeteriaService.getOrders(true));
      loadStats();
    } catch {
      /* keep last known board */
    }
  }, [loadStats]);

  useEffect(() => {
    (async () => {
      const [ordersRes, menuRes] = await Promise.allSettled([cafeteriaService.getOrders(true), cafeteriaService.getMenu({ includeArchived: showRemoved })]);
      loadSettings();
      loadStats();
      if (ordersRes.status === 'fulfilled') setOrders(ordersRes.value);
      if (menuRes.status === 'fulfilled') setMenu(menuRes.value);
      setLoading(false);
    })();
    // Polling is only a safety net for a missed socket event.
    const interval = setInterval(() => {
      loadOrders();
      loadMenu();
    }, 20000);
    const onOrders = () => {
      loadOrders();
      setHistoryVersion(v => v + 1);
    };
    const onMenu = () => {
      loadMenu();
      loadStats();
      setReviewsVersion(v => v + 1);
    };
    window.addEventListener(REALTIME_EVENTS.cafeteriaOrdersChanged, onOrders);
    window.addEventListener(REALTIME_EVENTS.cafeteriaMenuChanged, onMenu);
    window.addEventListener(REALTIME_EVENTS.settingsChanged, loadSettings);
    return () => {
      window.removeEventListener(REALTIME_EVENTS.settingsChanged, loadSettings);
      clearInterval(interval);
      window.removeEventListener(REALTIME_EVENTS.cafeteriaOrdersChanged, onOrders);
      window.removeEventListener(REALTIME_EVENTS.cafeteriaMenuChanged, onMenu);
    };
  }, [loadOrders, loadMenu, loadStats, loadSettings]);

  // The day's figures move with every order, so refresh them whenever the tab is open and orders change.
  useEffect(() => {
    if (section === 'history') void loadStats();
  }, [section, historyVersion, loadStats]);

  const chooseRange = (range: HistoryRange) => {
    setHistoryRange(range);
    setHistoryPage(1);
    if (range === 'CUSTOM') return;
    const from = new Date();
    if (range === 'WEEK') from.setDate(from.getDate() - 6);
    setHistoryFrom(range === 'ALL' ? '' : dayValue(from));
    setHistoryTo(range === 'ALL' ? '' : dayValue(new Date()));
  };

  // Debounce typing in the history search so each keystroke doesn't hit the API.
  useEffect(() => {
    if (section !== 'history') return;
    const handle = setTimeout(async () => {
      const query: OrderSearch = {
        status: historyStatus === 'ALL' ? undefined : historyStatus,
        search: historySearch.trim() || undefined,
        from: historyFrom ? new Date(`${historyFrom}T00:00:00`).toISOString() : undefined,
        to: historyTo ? new Date(`${historyTo}T23:59:59.999`).toISOString() : undefined,
        page: historyPage,
        history: true,
      };
      // A slow earlier response must not overwrite the result of a newer query.
      const request = ++historyRequest.current;
      setHistoryLoading(true);
      try {
        const result = await cafeteriaService.searchOrders(query);
        if (request === historyRequest.current) setHistory(result);
      } catch (err) {
        if (request === historyRequest.current) toast.error(getErrorMessage(err, 'Couldn’t load order history.'));
      } finally {
        if (request === historyRequest.current) setHistoryLoading(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [section, historyStatus, historySearch, historyFrom, historyTo, historyPage, historyVersion]);

  const liveOrders = orders.filter(o => ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status));
  const needle = menuSearch.trim().toLowerCase();
  const visibleMenu = menu
    .filter(m =>
        (menuView === 'removed' ? m.isArchived : !m.isArchived && (menuView === 'all' || !m.isAvailable)) &&
        (categoryFilter === 'ALL' || m.category === categoryFilter) &&
        (!needle || m.name.toLowerCase().includes(needle)))
    .sort((a, b) => {
      // Dishes without a limit count as having the most left; sold out sorts before available.
      const order =
        menuSort.by === 'price'
          ? a.price - b.price
          : menuSort.by === 'stock'
            ? (a.stock ?? 1e9) - (b.stock ?? 1e9)
            : menuSort.by === 'status'
              ? Number(a.isAvailable) - Number(b.isAvailable)
              : a.name.localeCompare(b.name);
      return (menuSort.descending ? -order : order) || a.name.localeCompare(b.name);
    });
  /** A column heading that sorts by it; clicking again reverses the order. */
  const sortHeading = (by: MenuSortKey, label: string, className?: string) => {
    const active = menuSort.by === by;
    const Arrow = !active ? ChevronsUpDown : menuSort.descending ? ArrowDown : ArrowUp;
    return (
      <TH className={className} aria-sort={active ? (menuSort.descending ? 'descending' : 'ascending') : 'none'}>
        <button
          type="button"
          onClick={() => setMenuSort({ by, descending: active && !menuSort.descending })}
          className={cn('inline-flex items-center gap-1 hover:text-ink', active && 'text-ink')}
        >
          {label}
          <Arrow className={cn('w-3.5 h-3.5', !active && 'text-ink-4')} aria-hidden />
        </button>
      </TH>
    );
  };
  const unavailableCount = menu.filter(m => !m.isAvailable && !m.isArchived).length;
  const listedCount = menu.filter(m => !m.isArchived).length;

  const clock = new Date().toTimeString().slice(0, 5);
  const kitchenClosed =
    !!settings?.cafeteriaOpensAt && !!settings.cafeteriaClosesAt && (clock < settings.cafeteriaOpensAt || clock > settings.cafeteriaClosesAt);

  // "12", "0012" and "#ORD-0012" all find order 12; a counter order's call number works too.
  const wanted = orderSearch.replace(/\D/g, '').replace(/^0+/, '');
  const matchesSearch = (o: Order) =>
    !orderSearch.trim() ||
    (!!wanted && (o.orderToken.replace(/\D/g, '').replace(/^0+/, '').includes(wanted) || String(o.callNumber ?? '') === wanted));

  const advanceOrder = async (order: Order, status: OrderStatus, paymentMethod?: CounterPaymentMethod) => {
    if (status === 'COLLECTED') {
      setCollectTarget(order);
      setCollectToken('');
      return;
    }
    setBusyId(order.id);
    try {
      const updated = await cafeteriaService.updateOrderStatus(order.id, status, {
        reason: status === 'CANCELLED' ? cancelReason.trim() : undefined,
        expectedStatus: order.status === 'PLACED' ? 'PLACED' : undefined,
        paymentMethod,
      });
      setOrders(prev => prev.map(o => (o.id === order.id ? updated : o)));
      setRecentOrders(prev => prev?.map(o => o.id === order.id ? updated : o) ?? null);
      if (status === 'READY') toast.success(updated.callNumber != null ? `Ready to call number ${updated.callNumber}` : `${order.orderToken} marked ready for pickup`);
      if (status === 'CANCELLED') toast.success(`${order.orderToken} ${order.status === 'PLACED' ? 'rejected' : 'cancelled'}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Couldn’t update the order.'));
      if (section === 'counter') void loadRecentOrders();
    } finally {
      setBusyId(null);
      setCancelTarget(null);
    }
  };

  const onCounterBilled = (order: Order) => {
    setLastBill(order);
    setOrders(previous => [order, ...previous.filter(existing => existing.id !== order.id)]);
    setRecentOrders(previous => [order, ...(previous ?? []).filter(existing => existing.id !== order.id)].slice(0, 10));
    void loadRecentOrders();
    void loadMenu();
    void loadStats();
    printKitchenReceipt(order);
  };

  const openCancellation = (order: Order, dish: typeof cancelDish = null) => {
    setCancelReason('');
    // Cancelling the only dish is cancelling the order.
    setCancelDish((order.orderItems?.length ?? 0) > 1 ? dish : null);
    setCancelTarget(order);
  };

  const confirmDishCancel = async () => {
    if (!cancelTarget || !cancelDish) return;
    setBusyId(cancelTarget.id);
    try {
      await cafeteriaService.cancelDish(cancelTarget.id, cancelDish.id, cancelReason.trim());
      toast.success(`${cancelDish.name} cancelled from ${cancelTarget.orderToken}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Couldn’t cancel that dish.'));
    } finally {
      setBusyId(null);
      setCancelTarget(null);
      await loadOrders();
    }
  };

  const toggleDish = async (order: Order, itemId: string, ready: boolean) => {
    try {
      await cafeteriaService.setItemReady(order.id, itemId, ready);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update that dish.'));
    }
    await loadOrders();
  };

  const markRestReady = async (order: Order) => {
    setBusyId(order.id);
    try {
      for (const item of order.orderItems ?? []) {
        if (!item.readyAt && !item.handedOverAt) await cafeteriaService.setItemReady(order.id, item.id, true);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not update those dishes.'));
    } finally {
      setBusyId(null);
      await loadOrders();
    }
  };

  const collectOrder = async () => {
    if (!collectTarget) return;
    setBusyId(collectTarget.id);
    try {
      const updated = await cafeteriaService.collectOrder(collectTarget, collectToken);
      setOrders(prev => prev.map(order => (order.id === updated.id ? updated : order)));
      toast.success(`${collectTarget.orderToken} collected`);
      setCollectTarget(null);
    } catch (err) {
      toast.error(getErrorMessage(err, 'That PIN didn’t match this order.'));
    } finally {
      setBusyId(null);
    }
  };

  const toggleAvailability = async (item: MenuItem, isAvailable: boolean) => {
    setMenu(prev => prev.map(m => (m.id === item.id ? { ...m, isAvailable } : m)));
    try {
      const saved = await cafeteriaService.updateMenuItem(item.id, { isAvailable });
      // The server is the authority (e.g. a dish with 0 portions can't be switched on).
      setMenu(prev => prev.map(m => (m.id === item.id ? saved : m)));
      if (isAvailable && !saved.isAvailable) toast.error(`${item.name} has no portions left — set its stock first`);
      else toast.success(`${item.name} ${saved.isAvailable ? 'is back on the menu' : 'marked sold out'}`);
    } catch (err) {
      setMenu(prev => prev.map(m => (m.id === item.id ? { ...m, isAvailable: !isAvailable } : m)));
      toast.error(getErrorMessage(err, `Couldn’t update ${item.name}.`));
    }
  };

  const removeItem = async (item: MenuItem) => {
    setBusyId(item.id);
    try {
      await cafeteriaService.deleteMenuItem(item.id);
      setMenu(prev => (showRemoved ? prev.map(m => (m.id === item.id ? { ...m, isArchived: true, isAvailable: false } : m)) : prev.filter(m => m.id !== item.id)));
      toast.success(`${item.name} removed from the menu`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Couldn’t remove ${item.name}.`));
    } finally {
      setBusyId(null);
      setRemoveTarget(null);
    }
  };

  const restoreItem = async (item: MenuItem) => {
    setBusyId(item.id);
    try {
      const restored = await cafeteriaService.restoreMenuItem(item.id);
      setMenu(prev => prev.map(m => (m.id === item.id ? restored : m)));
      toast.success(`${item.name} is back on the menu`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Couldn’t restore ${item.name}.`));
    } finally {
      setBusyId(null);
    }
  };

  const deleteReview = async (review: MenuReview) => {
    if (!reviewsFor) return;
    try {
      await cafeteriaService.deleteReview(reviewsFor.id, review.id);
      setReviews(prev => prev?.filter(r => r.id !== review.id) ?? null);
      toast.success('Review removed');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Couldn’t remove the review.'));
    }
  };

  const addPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !form) return;
    setUploading(true);
    try {
      const url = await cafeteriaService.uploadPhoto(file);
      setForm(prev => (prev ? { ...prev, photos: [...prev.photos, url] } : prev));
    } catch (err) {
      toast.error(getErrorMessage(err, 'Couldn’t upload the photo.'));
    } finally {
      setUploading(false);
    }
  };

  const saveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const price = parseFloat(form.price);
    if (!form.name.trim() || form.name.trim().length < 2) return void toast.error('Give the dish a name (at least 2 characters).');
    if (!Number.isFinite(price) || price <= 0) return void toast.error('Enter a price greater than 0.');
    const numbers = [form.stock, form.calories, form.proteinG, form.carbsG, form.fatG, form.fiberG, form.sugarG, form.sodiumMg];
    if (numbers.some(v => v.trim() !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0))) {
      return void toast.error('Stock and nutrition values must be numbers, 0 or more.');
    }
    if (form.stock.trim() !== '' && !Number.isInteger(Number(form.stock))) return void toast.error('Stock must be a whole number.');
    if (form.calories.trim() !== '' && !Number.isInteger(Number(form.calories))) return void toast.error('Calories must be a whole number.');
    setSaving(true);
    // When editing, a blank nutrition field is sent as null so the stored value is cleared.
    const blank = form.id ? null : undefined;
    const payload: MenuItemInput = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      category: form.category,
      price,
      isVeg: form.isVeg,
      spiceLevel: parseInt(form.spiceLevel, 10),
      imageUrl: form.photos[0],
      galleryUrls: form.photos.slice(1),
      stock: toNumber(form.stock) ?? blank,
      servingSize: form.servingSize.trim() || blank,
      calories: toNumber(form.calories) ?? blank,
      proteinG: toNumber(form.proteinG) ?? blank,
      carbsG: toNumber(form.carbsG) ?? blank,
      fatG: toNumber(form.fatG) ?? blank,
      fiberG: toNumber(form.fiberG) ?? blank,
      sugarG: toNumber(form.sugarG) ?? blank,
      sodiumMg: toNumber(form.sodiumMg) ?? blank,
      ingredients: toList(form.ingredients),
      allergens: toList(form.allergens),
    };
    try {
      if (form.id) {
        const updated = await cafeteriaService.updateMenuItem(form.id, payload);
        setMenu(prev => prev.map(m => (m.id === form.id ? updated : m)));
        toast.success(`${payload.name} updated`);
      } else {
        const created = await cafeteriaService.createMenuItem(payload);
        setMenu(prev => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        toast.success(`${payload.name} added to the menu`);
      }
      setForm(null);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Couldn’t save the item.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex items-end gap-3 mb-3">
        <Tabs
          className="flex-1 min-w-0"
          value={section}
          onChange={setSection}
          items={[
            { value: 'live', label: 'Live orders', count: liveOrders.length },
            { value: 'counter', label: 'Counter billing' },
            { value: 'history', label: 'History' },
            { value: 'menu', label: 'Menu', count: listedCount },
          ]}
        />
        <SoundControl sound={sound} onChange={setSound} className="shrink-0 mb-1" />
        {section === 'menu' && (
          <Button size="sm" className="shrink-0 mb-1" onClick={() => setForm(emptyForm)}>
            <Plus className="w-4 h-4" /> Add item
          </Button>
        )}
      </div>

      <div hidden={section !== 'counter'}>
        {lastBill && (
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-sm">{lastBill.orderToken} · {formatCurrency(lastBill.totalAmount)}{lastBill.callNumber != null && ` · Call ${lastBill.callNumber}`}</span>
            <Button size="sm" variant="secondary" onClick={() => printKitchenReceipt(lastBill)}>
              <Printer className="w-4 h-4" /> Reprint last bill
            </Button>
          </div>
        )}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_250px] items-start">
          <CafeteriaCounter menu={menu} onBilled={onCounterBilled} />
          {section === 'counter' && (
            <RecentCafeteriaOrders
              orders={recentOrders}
              unavailable={recentUnavailable}
              busyId={busyId}
              onApprove={(order, method) => advanceOrder(order, 'PREPARING', method)}
              onReject={openCancellation}
            />
          )}
        </div>
      </div>

      {/* Only what needs acting on: a closed kitchen, or dishes about to run out. */}
      {section === 'live' && kitchenClosed && (
        <p className="mb-3 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">
          The kitchen is closed, so new orders are refused. Hours: {settings?.cafeteriaOpensAt}–{settings?.cafeteriaClosesAt}.
        </p>
      )}
      {section === 'live' && !!stats?.lowStock.length && (
        <p className="mb-3 text-[13px] text-ink-3">Running low: {stats.lowStock.map(i => `${i.name} (${i.stock})`).join(', ')}</p>
      )}

      {section === 'live' && (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <div className="w-full sm:w-72">
            <Input
              aria-label="Find an order by number"
              inputMode="numeric"
              placeholder="Order number"
              leading={<Search className="w-4 h-4" aria-hidden />}
              value={orderSearch}
              onChange={e => setOrderSearch(e.target.value)}
              onKeyDown={e => e.key === 'Escape' && setOrderSearch('')}
            />
          </div>
          <div className="w-44">
            <Select
              aria-label="Order of the cards"
              value={newestFirst ? 'newest' : 'oldest'}
              onChange={e => {
                setNewestFirst(e.target.value === 'newest');
                localStorage.setItem('order-sort', e.target.value);
              }}
            >
              <option value="oldest">Oldest first</option>
              <option value="newest">Newest first</option>
            </Select>
          </div>
          {orderSearch && (
            <Button size="sm" variant="ghost" onClick={() => setOrderSearch('')}>
              Clear
            </Button>
          )}
          <Segmented
            className="sm:ml-auto max-w-full overflow-x-auto"
            value={stage}
            onChange={setStage}
            items={[
              { value: 'ALL', label: 'All', count: orders.filter(o => columns.some(c => c.statuses.includes(o.status))).length },
              ...columns.map(c => ({ value: c.title, label: c.title, count: orders.filter(o => inColumn(o, c)).length })),
            ]}
          />
        </div>
      )}

      {section === 'live' && (
        <div className={stage === 'ALL' ? 'grid gap-3 sm:grid-cols-3 items-start' : 'grid gap-3'}>
          {columns.filter(c => stage === 'ALL' || c.title === stage).map(column => {
            const columnOrders = liveOrders
              .filter(o => inColumn(o, column) && matchesSearch(o))
              .sort((a, b) => (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * (newestFirst ? -1 : 1));
            return (
              <section key={column.title} className="rounded-xl bg-sunken/60 border border-line p-2">
                <header className="flex items-center justify-between px-2.5 pt-1.5 pb-3">
                  <h2 className="text-sm font-medium text-ink">{column.title}</h2>
                  <span className="text-xs text-ink-3 tabular">{columnOrders.length}</span>
                </header>
                <div className={stage === 'ALL' || columnOrders.length === 0 ? 'space-y-2' : 'grid gap-2 items-start sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5'}>
                  {loading ? (
                    <Skeleton className="h-40 w-full rounded-lg" />
                  ) : columnOrders.length === 0 ? (
                    <p className="text-[13px] text-ink-4 text-center py-6">{orderSearch.trim() ? 'No match.' : column.empty}</p>
                  ) : (
                    columnOrders.map(order => {
                      const next = orderNextAction[order.status];
                      // The two cards of a split order open separately.
                      const cardId = `${column.title}:${order.id}`;
                      const open = openOrderId === cardId;
                      const preparing = column.title === 'Preparing';
                      const lines = order.orderItems ?? [];
                      // A ready order with no ticks (from before dishes were tracked) is wholly ready.
                      const untracked = order.status === 'READY' && !lines.some(i => i.readyAt);
                      const isReady = (i: (typeof lines)[number]) => untracked || !!i.readyAt;
                      const readyCount = lines.filter(isReady).length;
                      const given = lines.some(i => i.handedOverAt);
                      // Some dishes are waiting at the counter while others are still cooking.
                      const partly = readyCount > 0 && readyCount < lines.length;
                      const shown = preparing ? lines.filter(i => !isReady(i) && !i.handedOverAt) : lines;
                      // In the Ready column, dishes still cooking are listed but can't be acted on there.
                      const waiting = (i: (typeof lines)[number]) => order.status === 'READY' && !preparing && !isReady(i) && !i.handedOverAt;
                      const elsewhere = lines.length - shown.length;
                      return (
                        <article
                          key={order.id}
                          onClick={() => setOpenOrderId(open ? null : cardId)}
                          className={cn('bg-surface border rounded-lg cursor-pointer', open ? 'border-ink' : 'border-line')}
                        >
                          <div className="p-3">
                            <button type="button" aria-expanded={open} className="w-full flex items-start justify-between gap-3 text-left">
                              <span className="font-mono text-base font-semibold text-ink">
                                {order.orderToken}
                                {order.callNumber != null && <span className="ml-2">Call {order.callNumber}</span>}
                              </span>
                              <span className="text-xs text-ink-3 whitespace-nowrap pt-0.5">{timeAgo(order.createdAt)}</span>
                            </button>
                            <p className="mt-0.5 text-[13px] font-medium text-ink-2">
                              {order.orderType === 'DINE_IN'
                                ? `Dine in${order.tableNumber ? ` · Table ${order.tableNumber}` : ''}`
                                : `Pickup${order.pickupTime ? ` · ${formatTime(order.pickupTime)}` : ''}`}
                            </p>
                            {preparing && elsewhere > 0 && (
                              <p className="mt-0.5 text-[13px] font-medium text-ok">
                                {elsewhere} {elsewhere === 1 ? 'dish' : 'dishes'} already {given ? 'ready or given' : 'ready'}
                              </p>
                            )}
                            {!preparing && partly && (
                              <p className="mt-0.5 text-[13px] font-medium text-ok">
                                {readyCount} of {lines.length} ready
                              </p>
                            )}
                            <ul className="mt-2 space-y-0.5 text-sm text-ink">
                              {shown.map(item => (
                                <li key={item.id} className="flex items-center justify-between gap-3">
                                  <span className="flex items-center gap-2 min-w-0">
                                    {waiting(item) && <span className="w-6 h-6 shrink-0" />}
                                    {order.status !== 'PLACED' && !waiting(item) && (
                                      <button
                                        type="button"
                                        disabled={!!item.handedOverAt}
                                        aria-pressed={isReady(item)}
                                        aria-label={`${item.menuItem?.name} ready`}
                                        onClick={e => {
                                          e.stopPropagation();
                                          void toggleDish(order, item.id, !isReady(item));
                                        }}
                                        className={cn(
                                          'w-6 h-6 shrink-0 rounded-md border flex items-center justify-center',
                                          isReady(item) ? 'bg-ok-soft border-ok text-ok' : 'border-line text-transparent hover:text-ink-4',
                                          item.handedOverAt && 'opacity-40'
                                        )}
                                      >
                                        <Check className="w-4 h-4" />
                                      </button>
                                    )}
                                    <span className={cn(item.handedOverAt && 'line-through text-ink-4', waiting(item) && 'text-ink-4')}>
                                      <span className="font-semibold tabular">{item.quantity}×</span> {item.menuItem?.name}
                                    </span>
                                  </span>
                                  {item.handedOverAt && <span className="text-xs text-ink-4">Given</span>}
                                  {waiting(item) && <span className="text-xs font-medium text-warn">Preparing</span>}
                                  {open && (
                                    <span className="ml-auto text-ink-3 tabular">{formatCurrency(item.unitPrice * item.quantity)}</span>
                                  )}
                                  {open && !item.handedOverAt && !waiting(item) && (
                                    <button
                                      type="button"
                                      aria-label={`Cancel ${item.menuItem?.name}`}
                                      title="Cancel this dish"
                                      onClick={e => {
                                        e.stopPropagation();
                                        openCancellation(order, { id: item.id, name: item.menuItem?.name ?? 'Dish', amount: item.unitPrice * item.quantity });
                                      }}
                                      className="w-7 h-7 shrink-0 rounded-md border border-line flex items-center justify-center text-ink-3 hover:border-critical hover:text-critical"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  )}
                                </li>
                              ))}
                            </ul>
                            {!!order.removedItems?.length && (
                              <p className="mt-2 text-[13px] text-critical">
                                Cancelled: {order.removedItems.map(d => `${d.quantity}× ${d.name}`).join(', ')}
                              </p>
                            )}
                            {order.status === 'PLACED' && (
                              <p className="mt-2 text-sm font-semibold text-ink">Collect {formatCurrency(order.totalAmount)}</p>
                            )}
                            {order.note && <p className="mt-2 text-[13px] text-warn bg-warn-soft rounded-md px-2.5 py-1.5">{order.note}</p>}
                            {open && (
                              <dl className="mt-3 pt-2 border-t border-line space-y-1 text-[13px]">
                                {[
                                  ['Customer', order.user?.name ?? 'Walk-in'],
                                  ['Ordered', order.source === 'COUNTER' ? 'At the counter' : 'In the app'],
                                  ['Total', formatCurrency(order.totalAmount)],
                                  ['Paid by', order.paymentMethod ? `${order.paymentMethod}${order.demoPayment ? ' (demo, no money)' : ''}` : 'Not yet'],
                                ].map(([label, value]) => (
                                  <div key={label} className="flex justify-between gap-3">
                                    <dt className="text-ink-3">{label}</dt>
                                    <dd className="text-ink">{value}</dd>
                                  </div>
                                ))}
                              </dl>
                            )}
                          </div>
                          <div className="flex items-center justify-end gap-1 px-3 py-2 border-t border-line" onClick={e => e.stopPropagation()}>
                            {open && order.source === 'COUNTER' && (
                              <Button size="icon" variant="ghost" className="mr-auto" onClick={() => printKitchenReceipt(order)} aria-label={`Reprint ${order.orderToken}`}>
                                <Printer className="w-4 h-4" />
                              </Button>
                            )}
                            {!given && (
                              <Button size="sm" variant="ghost" onClick={() => openCancellation(order)}>
                                {order.status === 'PLACED' ? 'Reject' : 'Cancel'}
                              </Button>
                            )}
                            {next && order.status === 'PLACED' && (
                              <PayButtons busy={busyId === order.id} onPaid={method => advanceOrder(order, next.status, method)} />
                            )}
                            {preparing && order.status === 'READY' && (
                              <Button size="sm" isLoading={busyId === order.id} onClick={() => void markRestReady(order)}>
                                Mark ready
                              </Button>
                            )}
                            {next && order.status !== 'PLACED' && !(preparing && order.status === 'READY') && (
                              <Button
                                size="sm"
                                variant={order.status === 'READY' ? 'secondary' : 'primary'}
                                isLoading={busyId === order.id}
                                onClick={() => advanceOrder(order, next.status)}
                              >
                                {partly && order.status === 'READY' ? 'Hand over ready' : next.label}
                              </Button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {section === 'history' && stats && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 mb-4">
          {[
            {
              label: 'Orders today',
              value: String(stats.today.orders),
              hint: stats.today.byStatus.CANCELLED ? `${stats.today.byStatus.CANCELLED} cancelled` : 'None cancelled',
            },
            {
              label: 'Revenue today',
              value: formatCurrency(stats.today.revenue),
              hint: stats.today.demoRevenue ? `${formatCurrency(stats.today.demoRevenue)} of it demo money` : 'Paid orders only',
            },
            {
              label: 'Time to collect',
              value: stats.today.avgFulfilmentMinutes != null ? duration(stats.today.avgFulfilmentMinutes) : '—',
              hint: 'Average today',
            },
            {
              label: 'Top seller',
              value: stats.topItems[0]?.name ?? '—',
              hint: stats.topItems[0] ? `${stats.topItems[0].quantity} sold in 7 days` : 'No sales in 7 days',
            },
          ].map(tile => (
            <Card key={tile.label} className="p-4">
              <p className="text-[13px] text-ink-3">{tile.label}</p>
              <p className="mt-1 font-serif text-[24px] leading-tight text-ink tabular truncate" title={tile.value}>{tile.value}</p>
              <p className="mt-1 text-xs text-ink-4 truncate">{tile.hint}</p>
            </Card>
          ))}
        </div>
      )}

      {section === 'history' && (
        <Card>
          <div className="flex flex-wrap items-center gap-2 p-3 border-b border-line">
            <div className="flex-1 min-w-[200px]">
              <Input
                aria-label="Search orders"
                leading={<Search className="w-4 h-4" aria-hidden />}
                placeholder="Order number or customer"
                value={historySearch}
                onChange={e => {
                  setHistorySearch(e.target.value);
                  setHistoryPage(1);
                }}
              />
            </div>
            <Segmented
              value={historyRange}
              onChange={chooseRange}
              items={[
                { value: 'ALL', label: 'All' },
                { value: 'TODAY', label: 'Today' },
                { value: 'WEEK', label: '7 days' },
                { value: 'CUSTOM', label: 'Dates' },
              ]}
            />
            <div className="w-44">
              <Select
                aria-label="Status"
                value={historyStatus}
                onChange={e => {
                  setHistoryStatus(e.target.value as typeof historyStatus);
                  setHistoryPage(1);
                }}
              >
                <option value="ALL">All statuses</option>
                <option value="PREPARING">Preparing</option>
                <option value="READY">Ready</option>
                <option value="COLLECTED">Collected</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
            </div>
            {historyRange === 'CUSTOM' && (
              <div className="flex w-full items-center gap-2 text-[13px] text-ink-3">
                <Input
                  type="date"
                  aria-label="From date"
                  className="w-44"
                  value={historyFrom}
                  max={historyTo || undefined}
                  onChange={e => {
                    setHistoryFrom(e.target.value);
                    setHistoryPage(1);
                  }}
                />
                to
                <Input
                  type="date"
                  aria-label="To date"
                  className="w-44"
                  value={historyTo}
                  min={historyFrom || undefined}
                  onChange={e => {
                    setHistoryTo(e.target.value);
                    setHistoryPage(1);
                  }}
                />
              </div>
            )}
          </div>
          {history === null || (historyLoading && history.orders.length === 0) ? (
            <div className="pt-5">
              <SkeletonRows />
            </div>
          ) : history.orders.length === 0 ? (
            <EmptyState icon={ChefHat} title="No orders found" description="Try a different search, status or date range." />
          ) : (
            <>
              <Table>
                <THead className="border-t-0">
                  <tr>
                    <TH>Order</TH>
                    <TH>Customer</TH>
                    <TH>Items</TH>
                    <TH>Placed</TH>
                    <TH>Status</TH>
                    <TH className="text-right">Total</TH>
                    <TH aria-label="Reprint" />
                  </tr>
                </THead>
                <TBody>
                  {history.orders.map(order => (
                    <TR key={order.id}>
                      <TD className="whitespace-nowrap text-ink">
                        <span className="font-mono">{order.orderToken}</span>
                        <div className="text-xs text-ink-3">{order.source === 'COUNTER' ? 'Counter' : 'App'}</div>
                      </TD>
                      <TD className="text-ink">{order.user?.name ?? 'Walk-in'}</TD>
                      <TD className="max-w-[260px]">
                        <p className="line-clamp-2">{order.orderItems?.map(i => `${i.quantity}× ${i.menuItem?.name}`).join(', ')}</p>
                      </TD>
                      <TD className="whitespace-nowrap">
                        {formatTime(order.createdAt)}
                        <div className="text-xs text-ink-3">{formatDate(order.createdAt)}</div>
                      </TD>
                      <TD>
                        <Badge tone={orderTone(order.status)}>{orderLabel[order.status]}</Badge>
                      </TD>
                      <TD className="text-right tabular whitespace-nowrap">
                        <span className={cn(order.status === 'CANCELLED' ? 'line-through text-ink-4' : 'text-ink')}>
                          {formatCurrency(order.totalAmount)}
                        </span>
                        {order.paymentMethod && (
                          <div className="text-xs text-ink-3">
                            {order.paymentMethod === 'UPI' ? 'UPI' : humanize(order.paymentMethod)}
                            {order.demoPayment && ' (demo)'}
                          </div>
                        )}
                      </TD>
                      <TD className="w-12">
                        {order.status === 'COLLECTED' && order.source === 'COUNTER' && (
                          <Button size="icon" variant="ghost" onClick={() => printKitchenReceipt(order)} aria-label={`Reprint ${order.orderToken}`}>
                            <Printer className="w-4 h-4" />
                          </Button>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-line text-[13px] text-ink-3">
                <span className="tabular">
                  {history.total} order{history.total === 1 ? '' : 's'} · page {historyPage} of {history.totalPages}
                </span>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" disabled={historyPage <= 1 || historyLoading} onClick={() => setHistoryPage(p => p - 1)}>
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={historyPage >= history.totalPages || historyLoading}
                    onClick={() => setHistoryPage(p => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      )}

      {section === 'menu' && (
        <Card>
          <div className="flex flex-wrap items-center gap-2 p-3 border-b border-line">
            <div className="flex-1 min-w-[200px]">
              <Input aria-label="Search menu" leading={<Search className="w-4 h-4" aria-hidden />} placeholder="Search dishes" value={menuSearch} onChange={e => setMenuSearch(e.target.value)} />
            </div>
            <div className="w-48">
              <Select aria-label="Category" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value as typeof categoryFilter)}>
                <option value="ALL">All categories</option>
                {categories.map(c => (
                  <option key={c} value={c}>
                    {humanize(c)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-44">
              <Select aria-label="Show" value={menuView} onChange={e => setMenuView(e.target.value as typeof menuView)}>
                <option value="all">All dishes</option>
                <option value="soldout">{unavailableCount ? `Sold out (${unavailableCount})` : 'Sold out'}</option>
                <option value="removed">Removed</option>
              </Select>
            </div>
            {(menuSearch || categoryFilter !== 'ALL' || menuView !== 'all') && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setMenuSearch('');
                  setCategoryFilter('ALL');
                  setMenuView('all');
                }}
              >
                Clear
              </Button>
            )}
          </div>
          {loading ? (
            <div className="pt-5">
              <SkeletonRows />
            </div>
          ) : visibleMenu.length === 0 ? (
            <EmptyState
              icon={Soup}
              title={
                listedCount === 0 && menuView === 'all'
                  ? 'The menu is empty'
                  : menuView === 'soldout'
                    ? 'Nothing is sold out'
                    : menuView === 'removed'
                      ? 'No removed dishes'
                      : 'No dishes match'
              }
              description={menuView === 'all' ? 'Try another category or search, or add a dish.' : 'Dishes will show here when there are some.'}
              action={
                menuView === 'all' ? (
                  <Button size="sm" onClick={() => setForm({ ...emptyForm, category: categoryFilter === 'ALL' ? 'LUNCH' : categoryFilter })}>
                    <Plus className="w-4 h-4" /> Add item
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table>
              <THead className="border-t-0">
                <tr>
                  {sortHeading('name', 'Dish')}
                  {sortHeading('price', 'Price', 'text-right')}
                  {sortHeading('stock', 'Portions left')}
                  {sortHeading('status', 'Status')}
                  <TH className="text-right">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {visibleMenu.map(item => (
                  <TR key={item.id}>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt="" className="w-10 h-10 rounded-md object-cover shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-md bg-sunken shrink-0" aria-hidden />
                        )}
                        <VegMark isVeg={item.isVeg} />
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{item.name}</p>
                          <p className="text-xs text-ink-3">
                            {humanize(item.category)}
                            {!!item.reviewCount && (
                              <>
                                {' · '}
                                <button type="button" onClick={() => setReviewsFor(item)} className="underline underline-offset-2 hover:text-ink">
                                  <Star className="inline w-3 h-3 -mt-0.5" aria-hidden /> {item.rating.toFixed(1)} ({item.reviewCount} reviews)
                                </button>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                    </TD>
                    <TD className="text-right tabular text-ink">{formatCurrency(item.price)}</TD>
                    <TD className={cn('tabular', item.stock != null && item.stock <= 5 && 'text-critical')}>
                      {item.stock != null ? item.stock : 'No limit'}
                    </TD>
                    <TD>
                      <Badge tone={item.isArchived ? 'neutral' : item.isAvailable ? 'ok' : 'critical'}>
                        {item.isArchived ? 'Removed' : item.isAvailable ? 'Available' : 'Sold out'}
                      </Badge>
                    </TD>
                    <TD className="text-right whitespace-nowrap">
                      {item.isArchived ? (
                        <Button size="sm" variant="secondary" isLoading={busyId === item.id} onClick={() => restoreItem(item)}>
                          Restore
                        </Button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={item.isAvailable ? 'secondary' : 'primary'}
                            className="w-36 justify-center"
                            onClick={() => toggleAvailability(item, !item.isAvailable)}
                          >
                            {item.isAvailable ? 'Mark sold out' : 'Mark available'}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setForm(formFromItem(item))}>
                            Edit
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setRemoveTarget(item)}>
                            Remove
                          </Button>
                        </div>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      )}

      <Modal
        isOpen={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? 'Edit item' : 'Add to menu'}
        description={form?.id ? 'Changes appear in the app right away.' : 'New items are available to order immediately.'}
      >
        {form && (
          <form onSubmit={saveItem} className="space-y-4">
            <Input
              label="Name"
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Rajma rice"
              required
              autoFocus
            />
            <Textarea
              label="Description"
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder="Optional — a short line shown in the app"
              rows={2}
            />
            <div className="grid grid-cols-2 gap-4">
              <Select label="Category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value as MenuCategory })}>
                {categories.map(c => (
                  <option key={c} value={c}>
                    {humanize(c)}
                  </option>
                ))}
              </Select>
              <Input
                label="Price (₹)"
                type="number"
                min="1"
                step="0.01"
                value={form.price}
                onChange={e => setForm({ ...form, price: e.target.value })}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Select label="Spice level" value={form.spiceLevel} onChange={e => setForm({ ...form, spiceLevel: e.target.value })}>
                <option value="0">Not spicy</option>
                <option value="1">Mild</option>
                <option value="2">Medium</option>
                <option value="3">Hot</option>
              </Select>
              <Select
                label="Dietary"
                value={form.isVeg ? 'veg' : 'nonveg'}
                onChange={e => setForm({ ...form, isVeg: e.target.value === 'veg' })}
              >
                <option value="veg">Vegetarian</option>
                <option value="nonveg">Non-vegetarian</option>
              </Select>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-[13px] font-medium text-ink">Photos</legend>
              <p className="text-xs text-ink-3">The first photo is the cover shown on the menu.</p>
              <div className="flex flex-wrap gap-2">
                {form.photos.map((url, i) => (
                  <div key={url} className="relative">
                    <img src={url} alt="" className="w-20 h-20 rounded-md object-cover" />
                    <button
                      type="button"
                      aria-label="Remove photo"
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-ink text-white text-xs leading-5"
                      onClick={() => setForm({ ...form, photos: form.photos.filter((_, idx) => idx !== i) })}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {form.photos.length < 9 && (
                  <label className="w-20 h-20 rounded-md border border-dashed border-line flex items-center justify-center text-xs text-ink-3 cursor-pointer hover:bg-sunken">
                    {uploading ? 'Uploading…' : '+ Add'}
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={addPhoto} disabled={uploading} />
                  </label>
                )}
              </div>
            </fieldset>

            <Input
              label="Portions available today"
              type="number"
              min="0"
              step="1"
              value={form.stock}
              onChange={e => setForm({ ...form, stock: e.target.value })}
              hint="Leave blank to not track stock. At 0 the dish shows as sold out."
            />

            <fieldset className="space-y-3">
              <legend className="text-[13px] font-medium text-ink">Nutrition (per serving)</legend>
              <Input
                label="Serving size"
                value={form.servingSize}
                onChange={e => setForm({ ...form, servingSize: e.target.value })}
                placeholder="e.g. 1 plate (250 g)"
              />
              <div className="grid grid-cols-2 gap-4">
                {nutritionInputs.map(({ key, label }) => (
                  <Input
                    key={key}
                    label={label}
                    type="number"
                    min="0"
                    step="0.1"
                    value={form[key]}
                    onChange={e => setForm({ ...form, [key]: e.target.value })}
                  />
                ))}
              </div>
              <Input
                label="Ingredients"
                value={form.ingredients}
                onChange={e => setForm({ ...form, ingredients: e.target.value })}
                placeholder="Comma separated — rice, kidney beans, onion"
              />
              <Input
                label="Allergens"
                value={form.allergens}
                onChange={e => setForm({ ...form, allergens: e.target.value })}
                placeholder="Comma separated — gluten, dairy, nuts"
              />
            </fieldset>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setForm(null)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={saving}>
                {form.id ? 'Save changes' : 'Add item'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!removeTarget}
        title="Remove from the menu?"
        description={
          removeTarget
            ? `${removeTarget.name} disappears from the app straight away. Past orders keep it, and you can restore it later from “Removed”.`
            : ''
        }
        confirmLabel="Remove dish"
        destructive
        isLoading={busyId === removeTarget?.id}
        onConfirm={() => removeTarget && removeItem(removeTarget)}
        onCancel={() => setRemoveTarget(null)}
      />

      <Modal
        isOpen={!!collectTarget}
        onClose={() => setCollectTarget(null)}
        title="Verify pickup"
        description={collectTarget?.source === 'COUNTER'
          ? collectTarget.callNumber != null ? `Confirm call number ${collectTarget.callNumber} or the order token.` : `Confirm the order token ${collectTarget.orderToken}.`
          : 'Ask the customer for the 4-digit PIN shown in the app.'}
        footer={<><Button variant="ghost" onClick={() => setCollectTarget(null)}>Cancel</Button><Button onClick={collectOrder} isLoading={busyId === collectTarget?.id} disabled={!collectToken.trim()}>Verify & collect</Button></>}
        size="sm"
      >
        <Input label={collectTarget?.source === 'COUNTER' ? 'Order token or call number' : 'Pickup PIN'} placeholder={collectTarget?.source === 'COUNTER' ? collectTarget.orderToken : '4 digits'} autoComplete="off" value={collectToken} onChange={event => setCollectToken(event.target.value)} autoFocus onKeyDown={event => { if (event.key === 'Enter' && collectToken.trim()) void collectOrder(); }} />
      </Modal>

      <Modal
        isOpen={!!reviewsFor}
        onClose={() => setReviewsFor(null)}
        title={reviewsFor ? `Reviews · ${reviewsFor.name}` : 'Reviews'}
        description="Remove anything abusive or off-topic. The rating updates straight away."
      >
        {reviews === null ? (
          <SkeletonRows />
        ) : reviews.length === 0 ? (
          <p className="text-[13px] text-ink-3 py-6 text-center">No reviews left.</p>
        ) : (
          <ul className="divide-y divide-line -my-2">
            {reviews.map(review => (
              <li key={review.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] text-ink">
                    {review.user.name} · <span className="tabular">{review.rating}★</span>
                    <span className="text-ink-4"> · {timeAgo(review.createdAt)}</span>
                  </p>
                  {review.comment && <p className="text-[13px] text-ink-2 mt-0.5 break-words">{review.comment}</p>}
                </div>
                <Button size="sm" variant="ghost" onClick={() => deleteReview(review)}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <Modal
        isOpen={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        title={cancelDish ? `Cancel ${cancelDish.name}?` : cancelTarget?.status === 'PLACED' ? 'Reject this order?' : 'Cancel this order?'}
        description={
          cancelTarget && cancelDish
            ? `The rest of ${cancelTarget.orderToken} stays. ${formatCurrency(cancelDish.amount)} comes off the bill${cancelTarget.paymentMethod && !cancelTarget.demoPayment ? '. Return that money to the customer' : ''}.`
            : cancelTarget
            ? `${cancelTarget.orderToken} for ${cancelTarget.user?.name ?? 'Walk-in'} will be ${cancelTarget.status === 'PLACED' ? 'rejected' : 'cancelled'}.${cancelTarget.user ? ' The customer will see your reason.' : ''} Return any money already paid.`
            : ''
        }
        footer={<><Button variant="ghost" onClick={() => setCancelTarget(null)}>Keep order</Button><Button variant="danger" onClick={() => cancelDish ? void confirmDishCancel() : cancelTarget && advanceOrder(cancelTarget, 'CANCELLED')} isLoading={busyId === cancelTarget?.id} disabled={!cancelReason.trim()}>{cancelDish ? 'Cancel dish' : cancelTarget?.status === 'PLACED' ? 'Reject order' : 'Cancel order'}</Button></>}
        size="sm"
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {['An item ran out', 'The kitchen is closing', 'Customer asked at the counter'].map(reason => (
            <Button key={reason} variant={cancelReason === reason ? 'primary' : 'secondary'} onClick={() => setCancelReason(reason)}>{reason}</Button>
          ))}
        </div>
        <Input label={cancelTarget?.user ? 'Reason shown to the customer' : 'Cancellation reason'} placeholder={cancelDish ? 'Why is this dish being cancelled?' : 'Why is the order being cancelled?'} maxLength={200} value={cancelReason} onChange={event => setCancelReason(event.target.value)} />
      </Modal>
    </>
  );
};
