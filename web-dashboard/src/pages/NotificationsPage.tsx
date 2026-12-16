import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { notificationsService } from '../services/notifications.service';
import { REALTIME_EVENTS } from '../services/socket';
import { Notification } from '../types';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState, PageHeader, SkeletonRows } from '../components/ui/Feedback';
import { toast } from '../components/ui/Toast';
import { getErrorMessage, timeAgo } from '../lib/utils';

const toneFor = (type: Notification['type']) => type === 'ORDER' ? 'info' : 'neutral';

export const NotificationsPage: React.FC = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await notificationsService.list();
      setNotifications(result.data);
      setUnreadCount(result.meta.unreadCount);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Couldn’t load notifications.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(REALTIME_EVENTS.notificationsChanged, load);
    return () => window.removeEventListener(REALTIME_EVENTS.notificationsChanged, load);
  }, [load]);

  const markRead = async (notification: Notification) => {
    if (notification.read) return;
    setBusyId(notification.id);
    try {
      const updated = await notificationsService.markRead(notification.id);
      setNotifications(prev => prev.map(item => item.id === updated.id ? updated : item));
      setUnreadCount(count => Math.max(0, count - 1));
    } catch (err) {
      toast.error(getErrorMessage(err, 'Couldn’t mark the notification read.'));
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    try {
      await notificationsService.markAllRead();
      setNotifications(prev => prev.map(item => ({ ...item, read: true })));
      setUnreadCount(0);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Couldn’t mark notifications read.'));
    }
  };

  return <>
    <PageHeader eyebrow="Inbox" title="Notifications" description="Operational alerts and updates for the areas you manage." actions={unreadCount > 0 ? <Button size="sm" variant="secondary" onClick={markAllRead}><CheckCheck className="w-4 h-4" /> Mark all read</Button> : undefined} />
    <Card>
      {loading ? <SkeletonRows rows={5} /> : notifications.length === 0 ? <EmptyState icon={Bell} title="You’re all caught up" description="Order updates will appear here." /> : <ul className="divide-y divide-line">{notifications.map(notification => <li key={notification.id} className={`flex items-start gap-4 px-5 py-4 ${notification.read ? '' : 'bg-canvas/60'}`}><span className={`mt-2 h-2 w-2 rounded-full shrink-0 ${notification.read ? 'bg-line-strong' : 'bg-ink'}`} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium text-ink">{notification.title}</p><Badge tone={toneFor(notification.type)} dot={false}>{notification.type.replace('_', ' ')}</Badge></div><p className="text-[13px] text-ink-2 mt-1 leading-relaxed">{notification.body}</p><p className="text-xs text-ink-4 mt-1.5">{timeAgo(notification.createdAt)}</p></div>{!notification.read && <Button size="sm" variant="ghost" isLoading={busyId === notification.id} onClick={() => markRead(notification)}>Mark read</Button>}</li>)}</ul>}
    </Card>
  </>;
};
