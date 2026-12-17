import { api } from './api';
import { ApiResponse, CafeteriaStats, CounterPaymentMethod, MenuItem, MenuReview, Order, OrderStatus } from '../types';

export interface CounterOrderInput {
  requestId: string;
  callNumber?: number;
  note?: string;
  paymentMethod: CounterPaymentMethod;
  cashReceivedPaise?: number;
  items: { menuItemId: string; quantity: number }[];
}

type ClearableField = 'stock' | 'servingSize' | 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG' | 'sugarG' | 'sodiumMg';

/** Menu item payload where the optional nutrition scalars may be null (clears the stored value on update). */
export type MenuItemInput = Partial<Omit<MenuItem, ClearableField>> & {
  [K in ClearableField]?: MenuItem[K] | null;
};

export interface OrderSearch {
  limit?: number;
  history?: boolean;
  status?: OrderStatus;
  search?: string;
  /** ISO timestamps. */
  from?: string;
  to?: string;
  page?: number;
  /** false = finished orders only (collected or cancelled). */
  active?: boolean;
}

export const cafeteriaService = {
  getMenu: async (opts: { category?: string; includeArchived?: boolean } = {}): Promise<MenuItem[]> => {
    const res = await api.get<ApiResponse<MenuItem[]>>('/cafeteria/menu', {
      params: { category: opts.category, includeArchived: opts.includeArchived ? true : undefined },
    });
    return res.data.data;
  },

  restoreMenuItem: async (id: string): Promise<MenuItem> => {
    const res = await api.patch<ApiResponse<MenuItem>>(`/cafeteria/menu/${id}`, { isArchived: false, isAvailable: true });
    return res.data.data;
  },

  getReviews: async (menuItemId: string): Promise<MenuReview[]> => {
    const res = await api.get<ApiResponse<{ reviews: MenuReview[] }>>(`/cafeteria/menu/${menuItemId}/reviews`, { params: { limit: 50 } });
    return res.data.data.reviews;
  },

  deleteReview: async (menuItemId: string, reviewId: string): Promise<void> => {
    await api.delete(`/cafeteria/menu/${menuItemId}/reviews/${reviewId}`);
  },

  createMenuItem: async (item: MenuItemInput): Promise<MenuItem> => {
    const res = await api.post<ApiResponse<MenuItem>>('/cafeteria/menu', item);
    return res.data.data;
  },

  updateMenuItem: async (id: string, item: MenuItemInput): Promise<MenuItem> => {
    const res = await api.patch<ApiResponse<MenuItem>>(`/cafeteria/menu/${id}`, item);
    return res.data.data;
  },

  deleteMenuItem: async (id: string): Promise<void> => {
    await api.delete(`/cafeteria/menu/${id}`);
  },

  uploadPhoto: async (file: File): Promise<string> => {
    const body = new FormData();
    body.append('file', file);
    const res = await api.post<ApiResponse<{ url: string }>>('/uploads', body, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data.url;
  },

  // The live board needs every open order (however old), and none of the finished ones.
  getOrders: async (all = true, status?: OrderStatus): Promise<Order[]> => {
    const orders = new Map<string, Order>();
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page++) {
      const res = await api.get<ApiResponse<Order[]> & { meta: { totalPages: number } }>('/cafeteria/orders', {
        params: { all, status, active: status ? undefined : true, limit: 100, page },
      });
      for (const order of res.data.data) orders.set(order.id, order);
      totalPages = res.data.meta.totalPages;
    }
    return [...orders.values()];
  },

  searchOrders: async (query: OrderSearch): Promise<{ orders: Order[]; total: number; totalPages: number }> => {
    const res = await api.get<ApiResponse<Order[]> & { meta: { total: number; totalPages: number } }>('/cafeteria/orders', {
      params: { all: true, limit: 15, ...query },
    });
    return { orders: res.data.data, total: res.data.meta.total, totalPages: res.data.meta.totalPages };
  },

  getStats: async (): Promise<CafeteriaStats> => {
    const res = await api.get<ApiResponse<CafeteriaStats>>('/cafeteria/stats');
    return res.data.data;
  },

  createCounterOrder: async (input: CounterOrderInput): Promise<Order> => {
    const res = await api.post<ApiResponse<Order>>('/cafeteria/orders/counter', input);
    return res.data.data;
  },

  cancelDish: async (orderId: string, itemId: string, reason: string): Promise<Order> => {
    const res = await api.post<ApiResponse<Order>>(`/cafeteria/orders/${orderId}/items/${itemId}/cancel`, { reason });
    return res.data.data!;
  },

  getSlipCodes: async (id: string): Promise<{ handoverCode: string; pickupPin: string }> => {
    const res = await api.get<ApiResponse<{ handoverCode: string; pickupPin: string }>>(`/cafeteria/orders/${id}/slip`);
    return res.data.data!;
  },

  updateOrderStatus: async (id: string, status: OrderStatus, options?: { reason?: string; expectedStatus?: OrderStatus; paymentMethod?: CounterPaymentMethod }): Promise<Order> => {
    const res = await api.patch<ApiResponse<Order>>(`/cafeteria/orders/${id}/status`, { status, ...options });
    return res.data.data;
  },

  /** Ticks one dish of an order as ready, or takes the tick back. */
  setItemReady: async (orderId: string, itemId: string, ready: boolean): Promise<void> => {
    await api.patch(`/cafeteria/orders/${orderId}/items/${itemId}`, { ready });
  },

  collectOrder: async (order: Order, code: string): Promise<Order> => {
    const value = code.trim();
    const proof = order.source !== 'COUNTER' && /^\d{4}$/.test(value) ? { pin: value } : { orderToken: value };
    const res = await api.post<ApiResponse<Order>>(`/cafeteria/orders/${order.id}/collect`, proof);
    return res.data.data;
  },
};
