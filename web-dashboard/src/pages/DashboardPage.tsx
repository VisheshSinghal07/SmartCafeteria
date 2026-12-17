import React, { useCallback, useEffect, useState } from 'react';
import { REALTIME_EVENTS } from '../services/socket';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BarChart3, RefreshCw, UtensilsCrossed } from 'lucide-react';
import { cafeteriaService } from '../services/cafeteria.service';
import { usersService } from '../services/users.service';
import { analyticsService } from '../services/analytics.service';
import { CafeteriaStats, CampusAnalytics, Order, User } from '../types';
import { useAuthStore } from '../store/authStore';
import { Card, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState, PageHeader, Skeleton, SkeletonRows, Stat, StatGroup } from '../components/ui/Feedback';
import { Table, THead, TBody, TR, TH, TD } from '../components/ui/Table';
import { orderLabel, orderTone } from '../lib/status';
import { formatCurrency, formatTime, greeting } from '../lib/utils';

const ACTIVE_ORDER_STATUSES: Order['status'][] = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'];

export const DashboardPage: React.FC = () => {
  const user = useAuthStore(state => state.user);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<CafeteriaStats | null>(null);
  const [people, setPeople] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [analytics, setAnalytics] = useState<CampusAnalytics | null>(null);

  const fetchData = useCallback(async () => {
    setRefreshing(true);
    const [ordersRes, peopleRes, analyticsRes, statsRes] = await Promise.allSettled([
      cafeteriaService.getOrders(true),
      usersService.getAll(),
      analyticsService.getOverview(14),
      cafeteriaService.getStats(),
    ]);
    if (ordersRes.status === 'fulfilled') setOrders(ordersRes.value);
    if (peopleRes.status === 'fulfilled') setPeople(peopleRes.value);
    if (analyticsRes.status === 'fulfilled') setAnalytics(analyticsRes.value);
    if (statsRes.status === 'fulfilled') setStats(statsRes.value);
    setUpdatedAt(new Date());
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    fetchData();
    // Polling is only a safety net; every kind of change the overview summarises triggers a refetch.
    const interval = setInterval(fetchData, 60000);
    const live = [
      REALTIME_EVENTS.cafeteriaOrdersChanged,
      REALTIME_EVENTS.usersChanged,
    ];
    // Several events often land together (an order touches orders, stock and notifications):
    // coalesce them into one refetch.
    let pending: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(pending);
      pending = setTimeout(fetchData, 400);
    };
    live.forEach(name => window.addEventListener(name, onChange));
    return () => {
      clearInterval(interval);
      clearTimeout(pending);
      live.forEach(name => window.removeEventListener(name, onChange));
    };
  }, [fetchData]);

  const activeOrders = orders.filter(o => ACTIVE_ORDER_STATUSES.includes(o.status));
  const readyOrders = activeOrders.filter(o => o.status === 'READY').length;
  const roleCount = new Set(people.map(p => p.role)).size;
  const firstName = user?.name?.split(' ')[0];

  const today = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <>
      <PageHeader
        eyebrow={today}
        title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        description="Here’s what’s happening in the cafeteria right now."
        actions={
          <>
            {updatedAt && <span className="text-xs text-ink-4 mr-1">Updated {formatTime(updatedAt.toISOString())}</span>}
            <Button variant="secondary" size="sm" onClick={fetchData} disabled={refreshing}>
              <RefreshCw className={refreshing ? 'w-3.5 h-3.5 animate-spin' : 'w-3.5 h-3.5'} />
              Refresh
            </Button>
          </>
        }
      />

      {loading ? (
        <Skeleton className="h-[140px] w-full rounded-xl" />
      ) : (
        <StatGroup>
          <Stat label="Orders today" value={stats?.today.orders ?? '—'} detail="Not counting cancelled" />
          <Stat
            label="Revenue today"
            value={stats ? formatCurrency(stats.today.revenue) : '—'}
            detail={stats?.today.demoRevenue ? `${formatCurrency(stats.today.demoRevenue)} of it demo money` : 'Paid orders only'}
          />
          <Stat
            label="Kitchen queue"
            value={activeOrders.length}
            detail={readyOrders > 0 ? `${readyOrders} ready for pickup` : 'Nothing waiting at the counter'}
          />
          <Stat label="People" value={people.length} detail={`Across ${roleCount} roles`} />
        </StatGroup>
      )}

      <Card className="mt-6">
        <CardHeader
          title="Kitchen queue"
          description="Orders that haven’t been collected yet"
          action={
            <Link to="/cafeteria" className="text-[13px] text-ink-2 hover:text-ink inline-flex items-center gap-1">
              Kitchen board <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          }
        />
        {loading ? (
          <SkeletonRows rows={3} />
        ) : activeOrders.length === 0 ? (
          <EmptyState icon={UtensilsCrossed} title="The queue is clear" description="New orders from the app will show up here." />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Order</TH>
                <TH>Customer</TH>
                <TH>Items</TH>
                <TH>Type</TH>
                <TH>Status</TH>
                <TH className="text-right">Total</TH>
              </tr>
            </THead>
            <TBody>
              {activeOrders.slice(0, 6).map(order => (
                <TR key={order.id}>
                  <TD className="font-mono text-ink">{order.orderToken}</TD>
                  <TD className="text-ink">{order.user?.name ?? 'Walk-in'}</TD>
                  <TD className="max-w-[260px] truncate">
                    {order.orderItems?.map(i => `${i.quantity}× ${i.menuItem?.name}`).join(', ')}
                  </TD>
                  <TD>{order.source === 'COUNTER' ? 'Counter' : order.orderType === 'DINE_IN' ? 'Dine in' : 'Pickup'}</TD>
                  <TD>
                    <Badge tone={orderTone(order.status)}>{orderLabel[order.status]}</Badge>
                  </TD>
                  <TD className="text-right text-ink tabular">{formatCurrency(order.totalAmount)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      {analytics && (
        <Card className="mt-6">
          <CardHeader title="Cafeteria pulse" description="Fourteen-day operational trend, refreshed with the overview." action={<BarChart3 className="w-4 h-4 text-ink-3" />} />
          <div className="grid gap-4 border-t border-line p-5 sm:grid-cols-2">
            <div><p className="text-[13px] text-ink-3">Orders</p><p className="font-serif text-3xl text-ink mt-1">{analytics.summary.cafeteriaOrders}</p><p className="text-xs text-ink-3 mt-1">Paid orders, last {analytics.range.days} days</p></div>
            <div><p className="text-[13px] text-ink-3">Cafeteria revenue</p><p className="font-serif text-3xl text-ink mt-1">{formatCurrency(analytics.summary.cafeteriaRevenue)}</p><p className="text-xs text-ink-3 mt-1">Paid orders, last {analytics.range.days} days</p></div>
          </div>
          <div className="border-t border-line px-5 py-4">
            <div className="flex items-end gap-1 h-32" aria-label="Fourteen-day order trend">
              {analytics.trend.map(day => {
                const max = Math.max(...analytics.trend.map(item => item.cafeteriaOrders), 1);
                const total = day.cafeteriaOrders;
                return <div key={day.date} className="group flex-1 h-full flex flex-col justify-end items-center gap-1" title={`${day.date}: ${total} orders`}><div className="w-full max-w-6 rounded-t bg-ink/70 group-hover:bg-ink transition-colors" style={{ height: `${Math.max(total ? 8 : 2, (total / max) * 100)}%` }} /><span className="text-[11px] text-ink-4 tabular">{Number(day.date.slice(8))}</span></div>;
              })}
            </div>
            <div className="flex justify-between mt-3 text-[11px] text-ink-3"><span>Orders per day, by date</span><span>Last {analytics.range.days} days</span></div>
          </div>
        </Card>
      )}
    </>
  );
};
