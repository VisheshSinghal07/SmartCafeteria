import { useState } from 'react';
import { orderLabel, orderTone } from '../lib/status';
import { formatCurrency, formatTime } from '../lib/utils';
import { CounterPaymentMethod, Order } from '../types';
import { PayButtons } from './PayButtons';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Modal } from './ui/Modal';

interface Props {
  orders: Order[] | null;
  unavailable: boolean;
  busyId: string | null;
  onApprove: (order: Order, method: CounterPaymentMethod) => void;
  onReject: (order: Order) => void;
}

export function RecentCafeteriaOrders({ orders, unavailable, busyId, onApprove, onReject }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = orders?.find(order => order.id === selectedId);

  const actions = (order: Order) =>
    order.source !== 'COUNTER' && order.status === 'PLACED' ? (
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="danger-soft" disabled={busyId === order.id} onClick={() => { setSelectedId(null); onReject(order); }}>Reject</Button>
        <PayButtons busy={busyId === order.id} onPaid={method => onApprove(order, method)} />
      </div>
    ) : null;

  return (
    <Card className="min-w-0 p-3">
      <h2 className="px-1 mb-2 text-base font-medium">Latest 10 orders</h2>
      {unavailable && <p className="px-1 py-2 text-sm text-ink-3">Couldn’t refresh recent orders.</p>}
      {!orders && !unavailable && <p className="px-1 py-2 text-sm text-ink-3">Loading orders…</p>}
      {orders?.length === 0 && <p className="px-1 py-2 text-sm text-ink-3">No orders yet.</p>}
      <ul className="space-y-2">
        {orders?.map(order => (
          <li key={order.id} className="rounded-lg border border-line p-2">
            <button type="button" className="w-full rounded text-left hover:bg-sunken focus-visible:outline focus-visible:outline-2" onClick={() => setSelectedId(order.id)}>
              <span className="flex flex-wrap justify-between gap-x-2 text-sm font-medium">
                <span>{order.orderToken}</span><span>{formatCurrency(order.totalAmount)}</span>
              </span>
              <span className="flex flex-wrap justify-between gap-x-2 mt-1 text-xs text-ink-3">
                <span>{order.source === 'COUNTER' ? 'Counter' : 'Online'}{order.callNumber != null && ` · Call ${order.callNumber}`}</span>
                <span>{formatTime(order.createdAt)}</span>
              </span>
              <span className="block mt-1.5"><Badge tone={orderTone(order.status)}>{orderLabel[order.status]}</Badge></span>
            </button>
            {order.status === 'PLACED' && <div className="mt-2">{actions(order)}</div>}
          </li>
        ))}
      </ul>
      {selected && (
        <Modal isOpen onClose={() => setSelectedId(null)} title={selected.orderToken}
          description={selected.source === 'COUNTER' ? `Counter order${selected.callNumber != null ? ` · Call ${selected.callNumber}` : ''}` : `Online · ${selected.user?.name ?? 'Customer'}`}
          footer={actions(selected) ?? <Button variant="secondary" onClick={() => setSelectedId(null)}>Close</Button>}
        >
          <Badge tone={orderTone(selected.status)}>{orderLabel[selected.status]}</Badge>
          <p className="mt-2 text-sm text-ink-3">
            {selected.orderType === 'DINE_IN' ? 'Dine in' : 'Pickup'}
            {selected.tableNumber && ` · Table ${selected.tableNumber}`}
            {selected.pickupTime && ` · ${formatTime(selected.pickupTime)}`}
          </p>
          <ul className="mt-3 divide-y divide-line">
            {selected.orderItems?.map(item => (
              <li key={item.id} className="flex justify-between gap-4 py-2 text-sm">
                <span>{item.quantity} × {item.menuItem?.name ?? 'Menu item'}</span>
                <span>{formatCurrency(item.quantity * item.unitPrice)}</span>
              </li>
            ))}
          </ul>
          {selected.note && <p className="py-3 text-sm whitespace-pre-wrap">{selected.note}</p>}
          <div className="flex justify-between border-t border-line pt-3 font-medium"><span>Total</span><span>{formatCurrency(selected.totalAmount)}</span></div>
        </Modal>
      )}
    </Card>
  );
}
