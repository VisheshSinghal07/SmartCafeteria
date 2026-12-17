export type Role =
  | 'STUDENT'
  | 'FACULTY'
  | 'CAFETERIA_STAFF'
  | 'HANDOVER'
  | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  phone?: string;
  isActive: boolean;
  emailVerifiedAt?: string;
  verificationRequired?: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor: Pick<User, 'id' | 'name' | 'email' | 'role'>;
}

export interface Notification {
  id: string;
  type: 'ORDER' | 'SYSTEM';
  title: string;
  body: string;
  read: boolean;
  data?: Record<string, unknown> | null;
  createdAt: string;
}

export type MenuCategory = 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'BEVERAGES' | 'DESSERTS' | 'SPECIAL';

export interface MenuItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  category: MenuCategory;
  isVeg: boolean;
  spiceLevel: number;
  rating: number;
  isAvailable: boolean;
  /** True for dishes removed from the menu (only listed for staff, who can restore them). */
  isArchived?: boolean;
  imageUrl?: string;
  galleryUrls?: string[];
  servingSize?: string;
  /** Portions left today; absent when stock isn't tracked. */
  stock?: number | null;
  reviewCount?: number;
  calories?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  fiberG?: number;
  sugarG?: number;
  sodiumMg?: number;
  ingredients?: string[];
  allergens?: string[];
}

export type OrderType = 'PICKUP' | 'DINE_IN';
export type CounterPaymentMethod = 'CASH' | 'UPI' | 'CARD';
export type OrderStatus = 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'COLLECTED' | 'CANCELLED';

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  quantity: number;
  unitPrice: number;
  readyAt?: string | null;
  handedOverAt?: string | null;
  menuItem?: MenuItem;
}

export interface Order {
  id: string;
  userId: string | null;
  source?: 'ONLINE' | 'COUNTER';
  paymentMethod?: CounterPaymentMethod | null;
  /** Paid through the demo screen: no money was taken. */
  demoPayment?: boolean;
  cashReceivedPaise?: number | null;
  callNumber?: number | null;
  discountAmount?: number;
  orderType: OrderType;
  tableNumber?: string;
  orderToken: string;
  status: OrderStatus;
  pickupTime?: string;
  /** Dishes the counter cancelled out of this order. */
  removedItems?: { name: string; quantity: number; amount: number; reason: string }[] | null;
  totalAmount: number;
  note?: string;
  createdAt: string;
  user?: User;
  orderItems?: OrderItem[];
}

export interface Offer {
  id: string;
  title: string;
  description?: string;
  code: string;
  discountPercent: number;
  isBanner: boolean;
  imageUrl?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data: T;
}

export interface HistoryEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface CafeteriaStats {
  today: {
    orders: number;
    revenue: number;
    /** Part of the revenue that came through the demo payment screen. */
    demoRevenue: number;
    avgFulfilmentMinutes: number | null;
    byStatus: Partial<Record<OrderStatus, number>>;
  };
  trend: { date: string; orders: number; revenue: number }[];
  topItems: { id: string; name: string; quantity: number }[];
  lowStock: { id: string; name: string; stock: number }[];
}

export interface CampusAnalytics {
  range: { from: string; to: string; days: number };
  summary: {
    cafeteriaOrders: number;
    cafeteriaRevenue: number;
  };
  trend: Array<{
    date: string;
    cafeteriaOrders: number;
    cafeteriaRevenue: number;
  }>;
}

export interface MenuReview {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  user: { id: string; name: string };
}

export interface CampusSettings {
  /** HH:MM, or empty for no set hours (both must be set for hours to apply). */
  cafeteriaOpensAt: string;
  cafeteriaClosesAt: string;
}
