import { OrderStatus } from '@prisma/client';
import { prisma } from '../../config/db';

const dayKey = (date: Date) => date.toISOString().slice(0, 10);

export class AnalyticsService {
  async getOverview(days: number) {
    const end = new Date();
    const start = new Date(end);
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - (days - 1));

    const orders = await prisma.order.findMany({
      where: { createdAt: { gte: start }, status: { not: OrderStatus.CANCELLED } },
      select: { createdAt: true, totalAmount: true },
    });

    const trend = Array.from({ length: days }, (_, index) => {
      const date = new Date(start);
      date.setUTCDate(start.getUTCDate() + index);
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
