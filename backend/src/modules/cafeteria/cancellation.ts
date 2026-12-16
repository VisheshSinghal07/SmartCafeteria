import { OrderStatus } from '@prisma/client';
import { prisma } from '../../config/db';

/**
 * Adds who cancelled each cancelled order, and why. Read from the audit log, which already records
 * every status change, so the orders table needs no new columns.
 */
export const withCancellation = async <T extends { id: string; userId: string | null; status: OrderStatus }>(orders: T[]) => {
  const ids = orders.filter(o => o.status === OrderStatus.CANCELLED).map(o => o.id);
  if (ids.length === 0) return orders;

  const entries = await prisma.auditLog.findMany({
    where: { targetType: 'Order', targetId: { in: ids }, action: 'cafeteria_order.status_change' },
    orderBy: { createdAt: 'asc' },
    select: { targetId: true, actorId: true, metadata: true },
  });

  return orders.map(order => {
    const entry = entries.find(e => e.targetId === order.id && (e.metadata as { to?: string } | null)?.to === OrderStatus.CANCELLED);
    if (!entry) return order;
    return {
      ...order,
      cancelledBy: order.userId !== null && entry.actorId === order.userId ? ('CUSTOMER' as const) : ('COUNTER' as const),
      cancelReason: (entry.metadata as { reason?: string }).reason,
    };
  });
};
