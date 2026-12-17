import QRCode from 'qrcode';
import { cafeteriaService } from '../services/cafeteria.service';
import { Order } from '../types';
import { formatDate, formatTime } from './utils';

const escape = (text: string) => text.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const money = (value: number) => `₹${value.toFixed(2)}`;
const row = (left: string, right: string, className = '') =>
  `<div class="row ${className}"><span>${escape(left)}</span><span>${escape(right)}</span></div>`;

/** The QR code and PIN the customer shows to collect. Left off if the server can't give them. */
async function collectionCode(order: Order) {
  try {
    const { handoverCode, pickupPin } = await cafeteriaService.getSlipCodes(order.id);
    const qr = await QRCode.toString(handoverCode, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
    return `<div class="rule"></div><div class="center"><div class="qr">${qr}</div>
      <div>Collection PIN</div><div class="pin">${escape(pickupPin)}</div>
      <div class="small">Show the QR or PIN to collect</div></div>`;
  } catch {
    return `<div class="rule"></div><div class="center small">Collection code unavailable. Reprint this bill to add it.</div>`;
  }
}

/** The bill for a 58 mm receipt printer. */
export async function billHtml(order: Order) {
  const table = order.tableNumber ? ` · Table ${order.tableNumber}` : '';
  const type = order.orderType === 'DINE_IN' ? `Dine in${table}` : 'Pickup';
  const items = (order.orderItems ?? [])
    .map(item => row(`${item.quantity} × ${item.menuItem?.name ?? 'Menu item'}`, money(item.quantity * item.unitPrice)))
    .join('');
  const paid = order.paymentMethod
    ? row('Paid by', `${order.paymentMethod}${order.demoPayment ? ' (DEMO)' : ''}`)
    : '';
  const cash = order.cashReceivedPaise != null
    ? row('Cash received', money(order.cashReceivedPaise / 100)) +
      row('Change', money((order.cashReceivedPaise - Math.round(order.totalAmount * 100)) / 100))
    : '';
  const number = order.orderToken.replace('#', '');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Bill ${escape(number)}</title><style>
    @page { margin: 2mm }
    * { margin: 0; padding: 0; box-sizing: border-box }
    body { width: 52mm; max-width: 100%; color: #000; background: #fff; font: 9.5pt/1.35 Arial, sans-serif; overflow-wrap: anywhere }
    .center { text-align: center }
    .brand { font-size: 12pt; font-weight: 700; letter-spacing: .04em }
    .number { font-size: 19pt; font-weight: 700; line-height: 1.2; margin-top: 1mm }
    .call { display: inline-block; border: 1.5px solid #000; padding: .5mm 2mm; margin-top: 1mm; font-weight: 700 }
    .small { font-size: 8pt }
    .rule { border-top: 1px dashed #000; margin: 2mm 0 }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 2mm; margin: .7mm 0 }
    .row span:last-child { flex: none; text-align: right; overflow-wrap: normal }
    .total { font-size: 12pt; font-weight: 700 }
    .qr svg { display: block; width: 34mm; height: 34mm; margin: 1mm auto 2mm }
    .pin { font-size: 20pt; font-weight: 700; letter-spacing: .25em; padding-left: .25em }
  </style></head><body>
    <div class="center">
      <div class="brand">SMART CAFETERIA</div>
      <div class="number">${escape(number)}</div>
      ${order.callNumber != null ? `<div class="call">CALL ${order.callNumber}</div>` : ''}
      <div>${escape(`${order.source === 'COUNTER' ? 'Counter' : 'Online'} · ${type}`)}</div>
      <div class="small">${escape(`${formatDate(order.createdAt)} ${formatTime(order.createdAt)}`)}</div>
      ${order.pickupTime ? `<div class="small">${escape(`Pickup at ${formatTime(order.pickupTime)}`)}</div>` : ''}
    </div>
    <div class="rule"></div>
    ${items}
    <div class="rule"></div>
    ${order.discountAmount ? row('Discount', `-${money(order.discountAmount)}`) : ''}
    ${row('Total', money(order.totalAmount), 'total')}
    ${paid}${cash}
    ${order.note ? `<div class="rule"></div><div><b>Note:</b> ${escape(order.note)}</div>` : ''}
    ${await collectionCode(order)}
  </body></html>`;
}

export async function printKitchenReceipt(order: Order) {
  const html = await billHtml(order);
  const receipt = document.createElement('iframe');
  receipt.title = 'Bill';
  receipt.style.cssText = 'position:fixed;width:0;height:0;border:0';
  receipt.onload = () => {
    const frame = receipt.contentWindow;
    if (!frame) {
      receipt.remove();
      return;
    }
    frame.addEventListener('afterprint', () => receipt.remove(), { once: true });
    try {
      frame.focus();
      frame.print();
    } catch {
      receipt.remove();
    }
  };
  receipt.srcdoc = html;
  document.body.appendChild(receipt);
}
