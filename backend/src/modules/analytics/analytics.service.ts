import { OrderStatus } from '@prisma/client';
import { prisma } from '../../config/db';

// The server runs on the campus clock, so these are campus days.
const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export class AnalyticsService {
  async getOverview(days: number) {
    const end = new Date();
    const start = new Date(end);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));

    const orders = await prisma.order.findMany({
      where: { createdAt: { gte: start }, // Only paid orders: not ones still waiting at the counter, nor cancelled ones.
      status: { notIn: [OrderStatus.CANCELLED, OrderStatus.PLACED] } },
      select: { createdAt: true, totalAmount: true },
    });

    const trend = Array.from({ length: days }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return { date: dayKey(date), cafeteriaOrders: 0, cafeteriaRevenue: 0 };
    });
    const byDay = new Map(trend.map(item => [item.date, item]));

    orders.forEach(item => {
      const bucket = byDay.get(dayKey(item.createdAt));
      if (bucket) {
        bucket.cafeteriaOrders += 1;
        bucket.cafeteriaRevenue += item.totalAmount;
      }
    });

    return {
      range: { from: start.toISOString(), to: end.toISOString(), days },
      summary: {
        cafeteriaOrders: orders.length,
        cafeteriaRevenue: orders.reduce((total, item) => total + item.totalAmount, 0),
      },
      trend,
    };
  }
}

export const analyticsService = new AnalyticsService();
