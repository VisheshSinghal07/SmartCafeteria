import { useEffect } from 'react';
import { AppState } from 'react-native';
import { realtimeEvents, REALTIME_EVENTS } from './realtimeEvents';

/** How often to ask the server while an order is on its way. */
const POLL_MS = 15_000;

const refetch = () => {
  realtimeEvents.emit(REALTIME_EVENTS.cafeteriaOrdersChanged);
  realtimeEvents.emit(REALTIME_EVENTS.notificationsChanged);
};

/**
 * Backs up the live socket, which can miss changes: the phone was asleep, the network
 * dropped, or the change was made through another server sharing the same database.
 * Refetches when the app comes back to the front, and regularly while `waiting`.
 */
export const useLiveRefresh = (waiting: boolean) => {
  useEffect(() => {
    // Covers the first load too, so the unread dot doesn't depend on the socket connecting.
    refetch();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refetch();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') refetch();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [waiting]);
};
