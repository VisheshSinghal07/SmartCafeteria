import { Order } from '../types';
import { formatDate, formatTime } from './utils';

export function printKitchenReceipt(order: Order) {
  const receipt = document.createElement('iframe');
  receipt.title = 'Kitchen receipt';
  receipt.style.cssText = 'position:fixed;width:0;height:0;border:0';
  const table = order.tableNumber ? ` · Table ${order.tableNumber}` : '';
  const amounts = (value: number) => `INR ${value.toFixed(2)}`;
  const lines = [
    'SMART CAFETERIA',
    'KITCHEN RECEIPT',
    order.orderToken,
    ...(order.callNumber != null ? [`CALL NUMBER ${order.callNumber}`] : []),
    '',
    `${order.source === 'COUNTER' ? 'Counter' : 'Online'} · ${order.orderType === 'DINE_IN' ? `Dine in${table}` : 'Pickup'}`,
    `${formatDate(order.createdAt)} ${formatTime(order.createdAt)}`,
    ...(order.pickupTime ? [`Scheduled pickup ${formatDate(order.pickupTime)} ${formatTime(order.pickupTime)}`] : []),
    '--------------------------------',
    ...(order.orderItems ?? []).flatMap(item => [
      `${item.quantity} x ${item.menuItem?.name ?? 'Menu item'}`,
      amounts(item.quantity * item.unitPrice),
    ]),
    '--------------------------------',
    ...(order.note ? [`Note: ${order.note}`, ''] : []),
    ...(order.discountAmount ? [`Discount: ${amounts(order.discountAmount)}`] : []),
    `Total: ${amounts(order.totalAmount)}`,
    ...(order.paymentMethod ? [`Tender: ${order.paymentMethod}`] : []),
    ...(order.cashReceivedPaise != null ? [
      `Cash received: ${amounts(order.cashReceivedPaise / 100)}`,
      `Change: ${amounts((order.cashReceivedPaise - Math.round(order.totalAmount * 100)) / 100)}`,
    ] : []),
  ];
  receipt.onload = () => {
    const frame = receipt.contentWindow;
    const content = frame?.document.querySelector('pre');
    if (!frame || !content) {
      receipt.remove();
      return;
    }
    content.textContent = lines.join('\n');
    frame.addEventListener('afterprint', () => receipt.remove(), { once: true });
    try {
      frame.focus();
      frame.print();
    } catch {
      receipt.remove();
    }
  };
  receipt.srcdoc = `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <title>Kitchen receipt</title><style>
    @page { margin: 2mm }
    body { margin: 0; color: #000; background: #fff }
    pre { margin: 0; width: 52mm; max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere; font: 10pt/1.35 monospace }
    </style></head><body><pre></pre></body></html>`;
  document.body.appendChild(receipt);
}
