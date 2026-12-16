import { api } from './api';

export interface HistoryEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export const historyService = {
  list: async (): Promise<HistoryEntry[]> => {
    const res = await api.get<{ success: boolean; data: HistoryEntry[] }>('/history', { params: { limit: 50 } });
    return res.data.data;
  },
};
