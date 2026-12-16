import { api } from './api';
import { ApiResponse, CampusAnalytics } from '../types';

export const analyticsService = {
  getOverview: async (days = 14): Promise<CampusAnalytics> => {
    const res = await api.get<ApiResponse<CampusAnalytics>>('/analytics/overview', { params: { days } });
    return res.data.data;
  },
};
