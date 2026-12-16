import { createHmac } from 'crypto';
import { OrderStatus } from '@prisma/client';
import { config } from '../../config';

/**
 * The 4-digit code a customer says at the counter. Derived from the order id with the server's
 * secret, so it needs no database column, and every server sharing the secret agrees on it.
 */
export const pickupPin = (orderId: string) =>
  String(createHmac('sha256', config.jwt.secret).update(`pickup:${orderId}`).digest().readUInt32BE(0) % 10_000).padStart(4, '0');

/** Adds the PIN to an order that is ready, and only for the person who placed it. */
export const withPickupPin = <T extends { id: string; userId: string | null; status: OrderStatus }>(order: T, viewerId: string) =>
  order.userId === viewerId && order.status === OrderStatus.READY ? { ...order, pickupPin: pickupPin(order.id) } : order;
