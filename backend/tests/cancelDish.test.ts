import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/db';
import { app, authed, createStudent, loginAsCafeteriaStaff, cleanupRegisteredUsers } from './helpers';

const api = '/api/v1/cafeteria';
let staff: Awaited<ReturnType<typeof loginAsCafeteriaStaff>>;
let student: Awaited<ReturnType<typeof createStudent>>;

beforeAll(async () => {
  staff = await loginAsCafeteriaStaff();
  student = await createStudent();
});

afterAll(async () => {
  await cleanupRegisteredUsers();
  await prisma.$disconnect();
});

const place = async () => {
  const menu = await request(app).get(`${api}/menu`);
  const [a, b] = menu.body.data.filter((m: any) => m.isAvailable && m.stock === null);
  const res = await request(app)
    .post(`${api}/orders`)
    .set('Authorization', authed(student.accessToken))
    .send({ orderType: 'PICKUP', items: [{ menuItemId: a.id, quantity: 2 }, { menuItemId: b.id, quantity: 1 }] });
  expect(res.status).toBe(201);
  return res.body.data;
};

const cancel = (orderId: string, itemId: string, reason = 'Ran out', token = staff.accessToken) =>
  request(app).post(`${api}/orders/${orderId}/items/${itemId}/cancel`).set('Authorization', authed(token)).send({ reason });

describe('cancelling one dish of an order', () => {
  it('takes it off the bill, records why, and leaves the rest of an unpaid order unpaid', async () => {
    const order = await place();
    const [gone, kept] = order.orderItems;
    expect((await cancel(order.id, gone.id, 'Ran out', student.accessToken)).status).toBe(403);
    expect((await cancel(order.id, gone.id, '')).status).toBe(400);

    const res = await cancel(order.id, gone.id);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PLACED');
    expect(res.body.data.orderItems.map((i: any) => i.id)).toEqual([kept.id]);
    expect(res.body.data.totalAmount).toBeCloseTo(order.totalAmount - gone.quantity * gone.unitPrice);
    expect(res.body.data.removedItems).toMatchObject([{ quantity: gone.quantity, reason: 'Ran out' }]);
    expect((await cancel(order.id, gone.id)).status).toBe(404);
  });

  it('cancels the whole order when it was the only dish left', async () => {
    const order = await place();
    const [first, last] = order.orderItems;
    await cancel(order.id, first.id);
    const res = await cancel(order.id, last.id);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');
  });

  it('completes an order when everything still on it has already been handed over', async () => {
    const order = await place();
    const [first, second] = order.orderItems;
    const staffAuth = authed(staff.accessToken);
    await request(app).patch(`${api}/orders/${order.id}/status`).set('Authorization', staffAuth).send({ status: 'PREPARING', paymentMethod: 'CASH' });
    await request(app).patch(`${api}/orders/${order.id}/items/${first.id}`).set('Authorization', staffAuth).send({ ready: true });
    await prisma.orderItem.update({ where: { id: first.id }, data: { handedOverAt: new Date() } });
    expect((await cancel(order.id, first.id)).status).toBe(409);
    expect((await cancel(order.id, second.id)).body.data.status).toBe('COLLECTED');
  });
});
