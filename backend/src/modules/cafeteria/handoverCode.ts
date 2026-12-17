import { createHmac } from 'crypto';
import { config } from '../../config';

const sign = (orderId: string) => createHmac('sha256', config.jwt.secret).update(`handover:${orderId}`).digest('hex').slice(0, 24);

/** What the customer's QR code holds: the order id, signed so a code can't be made up. */
export const handoverCode = (orderId: string) => `SC1.${orderId}.${sign(orderId)}`;

/** The order a scanned code belongs to, or null if it isn't one of ours. */
export const orderIdFromCode = (code: string): string | null => {
  const [prefix, orderId, signature] = code.trim().split('.');
  return prefix === 'SC1' && orderId && signature === sign(orderId) ? orderId : null;
};
