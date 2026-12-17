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
  emailVerifiedAt?: string;
  verificationRequired?: boolean;
  createdAt: string;
}

export type MenuCategory = 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'BEVERAGES' | 'DESSERTS' | 'SPECIAL';

export interface MenuReview {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  user: { id: string; name: string };
}

export interface ReorderLine {
  menuItem: MenuItem;
  quantity: number;
  previousUnitPrice: number;
  available: boolean;
}

export interface MenuItem {
  /** Portions left today; absent when stock isn't tracked. */
  stock?: number | null;
  reviewCount?: number;
  id: string;
  name: string;
  description?: string;
  price: number;
  category: MenuCategory;
  isVeg: boolean;
  spiceLevel: number;
  rating: number;
  isAvailable: boolean;
  imageUrl?: string;
  galleryUrls?: string[];
  servingSize?: string;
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

export interface Order {
  id: string;
  userId: string;
  orderType: 'PICKUP' | 'DINE_IN';
  tableNumber?: string;
  orderToken: string;
  /** Sent only to the customer, while the order is ready. */
  pickupPin?: string;
  /** The value of the QR code; sent with the PIN. */
  handoverCode?: string;
  cancelledBy?: 'CUSTOMER' | 'COUNTER';
  cancelReason?: string;
  status: 'PLACED' | 'ACCEPTED' | 'PREPARING' | 'READY' | 'COLLECTED' | 'CANCELLED';
  pickupTime?: string;
  /** Dishes the counter cancelled out of this order. */
  removedItems?: { name: string; quantity: number; amount: number; reason: string }[] | null;
  totalAmount: number;
  note?: string;
  createdAt: string;
  orderItems?: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    readyAt?: string | null;
    handedOverAt?: string | null;
    menuItem: MenuItem;
  }>;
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

// Navigation Types
export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  MenuDetail: { item: MenuItem };
  Handover: undefined;
  OrderTrack: { order?: Order };
  Notifications: undefined;
  Sessions: undefined;
  History: undefined;
};

export type MainTabParamList = {
  CafeteriaTab: undefined;
  Cart: undefined;
  Orders: { placedOrderId?: string } | undefined;
  ProfileTab: undefined;
};

export type AuthStackParamList = {
  Login: undefined;
  Signup: undefined;
  ForgotPassword: undefined;
};

export interface AppNotification {
  id: string;
  type: 'ORDER' | 'SYSTEM';
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface CampusSettings {
  /** HH:MM, or empty when the kitchen has no set hours. */
  cafeteriaOpensAt: string;
  cafeteriaClosesAt: string;
}
