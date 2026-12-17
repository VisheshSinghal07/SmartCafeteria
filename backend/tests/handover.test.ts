import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { Role } from '@prisma/client';
import { prisma } from '../src/config/db';
import { app, authed, createStudent, loginAs, loginAsCafeteriaStaff, cleanupRegisteredUsers } from './helpers';

const api = '/api/v1/cafeteria';
let staff: Awaited<ReturnType<typeof loginAs>>;
let handover: Awaited<ReturnType<typeof loginAs>>;
let student: Awaited<ReturnType<typeof createStudent>>;
let handoverId = '';

beforeAll(async () => {
  staff = await loginAsCafeteriaStaff();
  student = await createStudent();
  const email = `handover-${randomUUID()}@example.test`;
  const user = await prisma.user.create({
    data: { name: 'Handover Person', email, passwordHash: await bcrypt.hash('Password@123', 10), role: Role.HANDOVER, emailVerifiedAt: new Date() },
  });
  handoverId = user.id;
  handover = await loginAs(email);
});

afterAll(async () => {
  await cleanupRegisteredUsers();
  await prisma.user.deleteMany({ where: { id: handoverId } });
  await prisma.$disconnect();
});

const placeAndAccept = async () => {
  const menu = await request(app).get(`${api}/menu`);
  const [a, b] = menu.body.data.filter((m: any) => m.isAvailable && m.stock === null);
  const placed = await request(app)
    .post(`${api}/orders`)
    .set('Authorization', authed(student.accessToken))
    .send({ orderType: 'PICKUP', items: [{ menuItemId: a.id, quantity: 1 }, { menuItemId: b.id, quantity: 1 }] });
  expect(placed.status).toBe(201);
  const accepted = await request(app)
    .patch(`${api}/orders/${placed.body.data.id}/status`)
    .set('Authorization', authed(staff.accessToken))
    .send({ status: 'ACCEPTED', paymentMethod: 'CASH' });
  expect(accepted.status).toBe(200);
  return accepted.body.data;
};

const tick = (orderId: string, itemId: string, token = staff.accessToken) =>
  request(app).patch(`${api}/orders/${orderId}/items/${itemId}`).set('Authorization', authed(token)).send({ ready: true });

const myOrder = async (id: string) =>
  (await request(app).get(`${api}/orders/${id}`).set('Authorization', authed(student.accessToken))).body.data;

const give = (body: object, token = handover.accessToken) =>
  request(app).post(`${api}/handover`).set('Authorization', authed(token)).send(body);

describe('handing over an order in two rounds', () => {
  it('gives ready dishes first and completes when the rest follow', async () => {
    const order = await placeAndAccept();
    const [first, second] = order.orderItems;

    expect((await tick(order.id, first.id)).body.data.status).toBe('READY');
    const code = (await myOrder(order.id)).handoverCode;
    expect(code).toBeTruthy();

    const seen = await request(app).post(`${api}/handover/lookup`).set('Authorization', authed(handover.accessToken)).send({ code });
    expect(seen.body.data.items.map((i: any) => i.ready).sort()).toEqual([false, true]);

    // A dish still cooking can't be handed over.
    expect((await give({ code, itemIds: [second.id] })).status).toBe(409);
    const firstRound = await give({ code, itemIds: [first.id] });
    expect(firstRound.body.data.status).toBe('PREPARING');
    // Scanning again can't collect the same dish twice.
    expect((await give({ code, itemIds: [first.id] })).status).toBe(409);

    // With food already given, the order can't be cancelled.
    const cancel = await request(app)
      .patch(`${api}/orders/${order.id}/status`)
      .set('Authorization', authed(staff.accessToken))
      .send({ status: 'CANCELLED', reason: 'no' });
    expect(cancel.status).toBe(409);

    await tick(order.id, second.id);
    expect((await give({ code, itemIds: [second.id] })).body.data.status).toBe('COLLECTED');
  });

  it('accepts the order number and PIN when the code can’t be scanned', async () => {
    const order = await placeAndAccept();
    await request(app).patch(`${api}/orders/${order.id}/status`).set('Authorization', authed(staff.accessToken)).send({ status: 'READY' });
    const { pickupPin } = await myOrder(order.id);
    const wrong = pickupPin === '0000' ? '1111' : '0000';
    const itemIds = order.orderItems.map((i: any) => i.id);

    expect((await give({ orderNumber: order.orderNumber, pin: wrong, itemIds })).status).toBe(404);
    expect((await give({ orderNumber: order.orderNumber, pin: pickupPin, itemIds })).body.data.status).toBe('COLLECTED');
  });

  it('keeps the handover role and customers within their limits', async () => {
    const order = await placeAndAccept();
    const item = order.orderItems[0].id;
    expect((await tick(order.id, item, handover.accessToken)).status).toBe(403);
    expect((await tick(order.id, item, student.accessToken)).status).toBe(403);
    expect((await give({ code: 'SC1.made.up', itemIds: [item] })).status).toBe(404);
    expect((await give({ code: 'x', itemIds: [item] }, student.accessToken)).status).toBe(403);
  });
});

describe('orders marked ready before dishes were tracked', () => {
  it('can still be handed over', async () => {
    const order = await placeAndAccept();
    await prisma.order.update({ where: { id: order.id }, data: { status: 'READY' } });
    const { handoverCode: code } = await myOrder(order.id);
    const done = await give({ code, itemIds: order.orderItems.map((i: any) => i.id) });
    expect(done.body.data.status).toBe('COLLECTED');
  });
});

describe('paying at the counter', () => {
  it('keeps an app order out of the kitchen until the payment is recorded', async () => {
    const menu = await request(app).get(`${api}/menu`);
    const dish = menu.body.data.find((m: any) => m.isAvailable && m.stock === null);
    const placed = await request(app)
      .post(`${api}/orders`)
      .set('Authorization', authed(student.accessToken))
      .send({ orderType: 'PICKUP', items: [{ menuItemId: dish.id, quantity: 1 }] });
    const move = (body: object) =>
      request(app).patch(`${api}/orders/${placed.body.data.id}/status`).set('Authorization', authed(staff.accessToken)).send(body);

    expect((await move({ status: 'PREPARING' })).status).toBe(409);
    const paid = await move({ status: 'PREPARING', paymentMethod: 'UPI' });
    expect(paid.body.data).toMatchObject({ status: 'PREPARING', paymentMethod: 'UPI' });
  });
});
