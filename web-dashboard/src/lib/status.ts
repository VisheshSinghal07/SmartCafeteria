import type { OrderStatus, Role } from '../types';

export type Tone = 'neutral' | 'ok' | 'warn' | 'critical' | 'info';

export const orderLabel: Record<OrderStatus, string> = {
  PLACED: 'Pay at counter',
  ACCEPTED: 'Preparing',
  PREPARING: 'Preparing',
  READY: 'Ready',
  COLLECTED: 'Collected',
  CANCELLED: 'Cancelled',
};

export const orderTone = (status: OrderStatus): Tone => {
  switch (status) {
    case 'PLACED':
    case 'ACCEPTED':
      return 'info';
    case 'PREPARING':
      return 'warn';
    case 'READY':
      return 'ok';
    case 'CANCELLED':
      return 'critical';
    default:
      return 'neutral';
  }
};

export const orderNextAction: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  PLACED: { status: 'PREPARING', label: 'Mark paid' },
  ACCEPTED: { status: 'READY', label: 'Mark ready' },
  PREPARING: { status: 'READY', label: 'Mark ready' },
  READY: { status: 'COLLECTED', label: 'Mark collected' },
};

export const roleLabel: Record<Role, string> = {
  ADMIN: 'Administrator',
  FACULTY: 'Faculty',
  STUDENT: 'Student',
  CAFETERIA_STAFF: 'Cafeteria staff',
  HANDOVER: 'Food handover',
};
