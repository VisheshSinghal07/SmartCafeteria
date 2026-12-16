import { api } from './api';
import { ApiResponse, HistoryEntry } from '../types';

export interface HistoryPage {
  entries: HistoryEntry[];
  total: number;
  totalPages: number;
}

export const historyService = {
  list: async (page = 1): Promise<HistoryPage> => {
    const res = await api.get<ApiResponse<HistoryEntry[]> & { meta?: { total: number; totalPages: number } }>('/history', {
      params: { page, limit: 30 },
    });
    return { entries: res.data.data, total: res.data.meta?.total ?? res.data.data.length, totalPages: res.data.meta?.totalPages ?? 1 };
  },
};
