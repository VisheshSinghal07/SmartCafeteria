import { api } from './api';
import { ApiResponse, Notification } from '../types';

interface NotificationResponse {
  data: Notification[];
  meta: { total: number; totalPages: number; page: number; limit: number; unreadCount: number };
}

export const notificationsService = {
  list: async (page = 1): Promise<NotificationResponse> => {
    const res = await api.get<ApiResponse<Notification[]> & { meta: NotificationResponse['meta'] }>('/notifications', { params: { page, limit: 30 } });
    return { data: res.data.data, meta: res.data.meta };
  },
  markRead: async (id: string): Promise<Notification> => {
    const res = await api.patch<ApiResponse<Notification>>(`/notifications/${id}/read`);
    return res.data.data;
  },
  markAllRead: async (): Promise<void> => {
    await api.patch('/notifications/read-all');
  },
};
