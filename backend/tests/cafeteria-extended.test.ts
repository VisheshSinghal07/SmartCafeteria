import { pickupPin } from '../src/modules/cafeteria/pickupPin';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { app, authed, cleanupRegisteredUsers, createStudent, loginAsCafeteriaStaff } from './helpers';
import { prisma } from '../src/config/db';

const tag = randomUUID().slice(0, 6);
let staffToken: string;
let tracked: { id: string };
let plain: { id: string };
// Extra dishes created inside tests; removed after the users (and so their orders) are cleaned up.
const extraItems: string[] = [];

beforeAll(async () => {
  staffToken = (await loginAsCafeteriaStaff()).accessToken;
  tracked = await prisma.menuItem.create({
    data: { name: `Stocked ${tag}`, price: 20, category: 'SNACKS', stock: 2, calories: 150, allergens: ['Dairy'] },
  });
  plain = await prisma.menuItem.create({ data: { name: `Plain ${tag}`, price: 10, category: 'SNACKS', calories: 900 } });
});

afterAll(async () => {
  await cleanupRegisteredUsers();
  await prisma.menuItem.deleteMany({ where: { id: { in: [tracked.id, plain.id, ...extraItems] } } });
});

const order = (token: string, menuItemId: string, quantity = 1, extra: object = {}) =>
  request(app)
    .post('/api/v1/cafeteria/orders')
    .set('Authorization', authed(token))
    .send({ orderType: 'PICKUP', items: [{ menuItemId, quantity }], ...extra });

const setStatus = (token: string, id: string, status: string) =>
  request(app).patch(`/api/v1/cafeteria/orders/${id}/status`).set('Authorization', authed(token)).send({ status, ...(status === 'ACCEPTED' && { paymentMethod: 'CASH' }) });

/** Hands a READY order over the way the counter does: with the customer's PIN. */
const collect = async (id: string) =>
  request(app).post(`/api/v1/cafeteria/orders/${id}/collect`).set('Authorization', authed(staffToken)).send({ pin: pickupPin(id) });

describe('stock', () => {
  it('claims stock on order, sells out at zero, and restores it on cancel', async () => {
    const student = await createStudent();
    const first = await order(student.accessToken, tracked.id, 2);
    expect(first.status).toBe(201);
    expect(await prisma.menuItem.findUnique({ where: { id: tracked.id } })).toMatchObject({ stock: 0, isAvailable: false });

    const soldOut = await order(student.accessToken, tracked.id, 1);
    expect(soldOut.status).toBe(400);

    const cancelled = await setStatus(student.accessToken, first.body.data.id, 'CANCELLED');
    expect(cancelled.status).toBe(200);
    expect(await prisma.menuItem.findUnique({ where: { id: tracked.id } })).toMatchObject({ stock: 2, isAvailable: true });
  });

  it('refuses more than the remaining portions', async () => {
    const student = await createStudent();
    const res = await order(student.accessToken, tracked.id, 3);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Only 2 left/);
  });
});

describe('order status flow', () => {
  it('lets staff move an order forward but not backward', async () => {
    const student = await createStudent();
    const placed = await order(student.accessToken, plain.id);
    const id = placed.body.data.id;

    expect((await setStatus(staffToken, id, 'READY')).status).toBe(409);
    expect((await setStatus(staffToken, id, 'ACCEPTED')).status).toBe(200);
    const staleRejection = await request(app).patch(`/api/v1/cafeteria/orders/${id}/status`)
      .set('Authorization', authed(staffToken))
      .send({ status: 'CANCELLED', expectedStatus: 'PLACED' });
    expect(staleRejection.status).toBe(409);
    expect((await setStatus(staffToken, id, 'PREPARING')).status).toBe(200);
    const back = await setStatus(staffToken, id, 'ACCEPTED');
    expect(back.status).toBe(409);
    expect((await setStatus(staffToken, id, 'READY')).status).toBe(200);
    expect((await collect(id)).status).toBe(200);
  });
});

describe('pickup PIN', () => {
  it('is shown only to the customer once ready, and is needed to collect', async () => {
    const student = await createStudent();
    const id = (await order(student.accessToken, plain.id)).body.data.id;
    const read = (token: string) => request(app).get(`/api/v1/cafeteria/orders/${id}`).set('Authorization', authed(token));

    expect((await read(student.accessToken)).body.data.pickupPin).toBeUndefined();
    expect((await setStatus(staffToken, id, 'ACCEPTED')).status).toBe(200);
    expect((await setStatus(staffToken, id, 'READY')).status).toBe(200);
    expect((await read(student.accessToken)).body.data.pickupPin).toBe(pickupPin(id));
    expect((await read(staffToken)).body.data.pickupPin).toBeUndefined();

    const attempt = (body: object) =>
      request(app).post(`/api/v1/cafeteria/orders/${id}/collect`).set('Authorization', authed(staffToken)).send(body);
    const wrong = String((Number(pickupPin(id)) + 1) % 10000).padStart(4, '0');
    expect((await attempt({ pin: wrong })).status).toBe(409);
    // The order token alone isn't enough for an app order.
    const token = (await read(student.accessToken)).body.data.orderToken;
    expect((await attempt({ orderToken: token })).status).toBe(409);
    expect((await attempt({ pin: pickupPin(id) })).status).toBe(200);
  });
});

describe('counter cancellation', () => {
  it('needs a reason, and the customer sees it', async () => {
    const student = await createStudent();
    const id = (await order(student.accessToken, plain.id)).body.data.id;

    expect((await setStatus(staffToken, id, 'CANCELLED')).status).toBe(400);
    const cancelled = await request(app)
      .patch(`/api/v1/cafeteria/orders/${id}/status`)
      .set('Authorization', authed(staffToken))
      .send({ status: 'CANCELLED', reason: 'An item ran out' });
    expect(cancelled.status).toBe(200);

    const seen = await request(app).get(`/api/v1/cafeteria/orders/${id}`).set('Authorization', authed(student.accessToken));
    expect(seen.body.data).toMatchObject({ cancelledBy: 'COUNTER', cancelReason: 'An item ran out' });
  });
});

describe('counter billing', () => {
  it('shares the live queue, bills server prices once, and restricts billing to staff', async () => {
    const student = await createStudent();
    const requestId = randomUUID();
    const otherRequestId = randomUUID();
    const bill = (token: string, id = requestId, payment: { paymentMethod: string; cashReceivedPaise?: number } = { paymentMethod: 'UPI' }) => request(app)
      .post('/api/v1/cafeteria/orders/counter')
      .set('Authorization', authed(token))
      .send({
        requestId: id, ...payment, orderType: 'PICKUP', callNumber: 33,
        items: [{ menuItemId: tracked.id, quantity: 1, unitPrice: 1 }], totalAmount: 1,
      });

    try {
      expect((await bill(student.accessToken)).status).toBe(403);
      const results = await Promise.all([bill(staffToken), bill(staffToken)]);
      for (const result of results) {
        expect(result.status).toBe(201);
        expect(result.body.data).toMatchObject({
          id: requestId, userId: null, source: 'COUNTER', paymentMethod: 'UPI',
          status: 'PREPARING', orderType: 'DINE_IN', callNumber: 33, totalAmount: 20,
        });
      }
      expect(await prisma.menuItem.findUnique({ where: { id: tracked.id } })).toMatchObject({ stock: 1 });
      const duplicateCall = await bill(staffToken, otherRequestId);
      expect(duplicateCall.status).toBe(409);
      expect(duplicateCall.body.message).toMatch(/Call number 33 is already in use/);
      expect(await prisma.menuItem.findUnique({ where: { id: tracked.id } })).toMatchObject({ stock: 1 });

      const queue = await request(app).get('/api/v1/cafeteria/orders?all=true&active=true')
        .set('Authorization', authed(staffToken));
      expect(queue.body.data).toEqual(expect.arrayContaining([expect.objectContaining({ id: requestId })]));
      const history = await request(app).get('/api/v1/cafeteria/orders?all=true&history=true')
        .set('Authorization', authed(staffToken));
      expect(history.body.data).toEqual(expect.arrayContaining([expect.objectContaining({ id: requestId, status: 'PREPARING' })]));
      expect((await setStatus(staffToken, requestId, 'READY')).status).toBe(200);
      const collected = await request(app).post(`/api/v1/cafeteria/orders/${requestId}/collect`)
        .set('Authorization', authed(staffToken)).send({ orderToken: '33' });
      expect(collected.status).toBe(200);
      expect((await bill(staffToken, otherRequestId, { paymentMethod: 'CASH' })).status).toBe(400);
      expect((await bill(staffToken, otherRequestId, { paymentMethod: 'CASH', cashReceivedPaise: 1999 })).status).toBe(400);
      expect(await prisma.menuItem.findUnique({ where: { id: tracked.id } })).toMatchObject({ stock: 1 });
      const cashBill = await bill(staffToken, otherRequestId, { paymentMethod: 'CASH', cashReceivedPaise: 5000 });
      expect(cashBill.status).toBe(201);
      expect(cashBill.body.data).toMatchObject({ totalAmount: 20, cashReceivedPaise: 5000, orderType: 'DINE_IN' });
    } finally {
      await prisma.order.deleteMany({ where: { id: { in: [requestId, otherRequestId] } } });
      await prisma.menuItem.update({ where: { id: tracked.id }, data: { stock: 2, isAvailable: true } });
    }
  });
});

describe('pickup time validation', () => {
  it('rejects a pickup time in the past', async () => {
    const student = await createStudent();
    const res = await order(student.accessToken, plain.id, 1, { pickupTime: new Date(Date.now() - 3_600_000).toISOString() });
    expect(res.status).toBe(400);
  });
});

describe('GET /cafeteria/menu filters', () => {
  it('filters by calories and excludes allergens case-insensitively', async () => {
    const lowCal = await request(app).get('/api/v1/cafeteria/menu').query({ search: tag, maxCalories: 200 });
    expect(lowCal.body.data.map((i: { id: string }) => i.id)).toEqual([tracked.id]);

    const noDairy = await request(app).get('/api/v1/cafeteria/menu').query({ search: tag, excludeAllergens: 'dairy' });
    expect(noDairy.body.data.map((i: { id: string }) => i.id)).toEqual([plain.id]);
  });

  it('sorts by price and rejects an unknown sort', async () => {
    const asc = await request(app).get('/api/v1/cafeteria/menu').query({ search: tag, sort: 'price_desc' });
    expect(asc.body.data.map((i: { id: string }) => i.id)).toEqual([tracked.id, plain.id]);
    expect((await request(app).get('/api/v1/cafeteria/menu').query({ sort: 'nope' })).status).toBe(400);
  });
});

describe('order history', () => {
  it('searches by order number and returns reorder lines with availability', async () => {
    const student = await createStudent();
    const placed = await order(student.accessToken, plain.id, 2);
    const { id, orderNumber } = placed.body.data;

    const found = await request(app)
      .get('/api/v1/cafeteria/orders')
      .set('Authorization', authed(student.accessToken))
      .query({ search: String(orderNumber) });
    expect(found.body.data.map((o: { id: string }) => o.id)).toEqual([id]);

    const none = await request(app)
      .get('/api/v1/cafeteria/orders')
      .set('Authorization', authed(student.accessToken))
      .query({ from: new Date(Date.now() + 86_400_000).toISOString() });
    expect(none.body.data).toHaveLength(0);

    const reorder = await request(app).get(`/api/v1/cafeteria/orders/${id}/reorder`).set('Authorization', authed(student.accessToken));
    expect(reorder.status).toBe(200);
    expect(reorder.body.data).toHaveLength(1);
    expect(reorder.body.data[0]).toMatchObject({ quantity: 2, available: true, previousUnitPrice: 10 });
  });
});

describe('reviews', () => {
  it('only lets customers who collected the dish review it, and updates the average', async () => {
    const student = await createStudent();
    const tooEarly = await request(app)
      .put(`/api/v1/cafeteria/menu/${plain.id}/reviews/mine`)
      .set('Authorization', authed(student.accessToken))
      .send({ rating: 4 });
    expect(tooEarly.status).toBe(403);

    const placed = await order(student.accessToken, plain.id);
    await setStatus(staffToken, placed.body.data.id, 'ACCEPTED');
    await setStatus(staffToken, placed.body.data.id, 'READY');
    await collect(placed.body.data.id);

    const review = await request(app)
      .put(`/api/v1/cafeteria/menu/${plain.id}/reviews/mine`)
      .set('Authorization', authed(student.accessToken))
      .send({ rating: 2, comment: 'Meh' });
    expect(review.status).toBe(200);
    expect(await prisma.menuItem.findUnique({ where: { id: plain.id } })).toMatchObject({ rating: 2, reviewCount: 1 });

    // Re-submitting edits the same review rather than adding another.
    await request(app)
      .put(`/api/v1/cafeteria/menu/${plain.id}/reviews/mine`)
      .set('Authorization', authed(student.accessToken))
      .send({ rating: 5 });
    const list = await request(app).get(`/api/v1/cafeteria/menu/${plain.id}/reviews`);
    expect(list.body.data.reviews).toHaveLength(1);
    expect(list.body.data.distribution[5]).toBe(1);
    expect(await prisma.menuItem.findUnique({ where: { id: plain.id } })).toMatchObject({ rating: 5, reviewCount: 1 });

    const removed = await request(app).delete(`/api/v1/cafeteria/menu/${plain.id}/reviews/mine`).set('Authorization', authed(student.accessToken));
    expect(removed.status).toBe(200);
    expect(await prisma.menuItem.findUnique({ where: { id: plain.id } })).toMatchObject({ rating: 4.5, reviewCount: 0 });
  });
});

describe('GET /cafeteria/stats', () => {
  it('is staff-only and reports today and the 7-day trend', async () => {
    const student = await createStudent();
    expect((await request(app).get('/api/v1/cafeteria/stats').set('Authorization', authed(student.accessToken))).status).toBe(403);

    const res = await request(app).get('/api/v1/cafeteria/stats').set('Authorization', authed(staffToken));
    expect(res.status).toBe(200);
    expect(res.body.data.trend).toHaveLength(7);
    expect(res.body.data.today).toHaveProperty('revenue');
    expect(Array.isArray(res.body.data.topItems)).toBe(true);
  });
});

describe('review moderation', () => {
  it('lets staff remove a customer review, and nobody else', async () => {
    const [student, other] = await Promise.all([createStudent(), createStudent()]);
    const placed = await order(student.accessToken, plain.id);
    await setStatus(staffToken, placed.body.data.id, 'ACCEPTED');
    await setStatus(staffToken, placed.body.data.id, 'READY');
    await collect(placed.body.data.id);
    const review = await request(app)
      .put(`/api/v1/cafeteria/menu/${plain.id}/reviews/mine`)
      .set('Authorization', authed(student.accessToken))
      .send({ rating: 1, comment: 'rude text' });
    expect(review.status).toBe(200);

    const url = `/api/v1/cafeteria/menu/${plain.id}/reviews/${review.body.data.id}`;
    expect((await request(app).delete(url).set('Authorization', authed(other.accessToken))).status).toBe(403);
    expect((await request(app).delete(url).set('Authorization', authed(staffToken))).status).toBe(200);
    expect(await prisma.menuItem.findUnique({ where: { id: plain.id } })).toMatchObject({ rating: 4.5, reviewCount: 0 });
  });
});

describe('removed dishes', () => {
  it('are hidden from customers, listed for staff, and can be restored', async () => {
    const student = await createStudent();
    const removed = await request(app).delete(`/api/v1/cafeteria/menu/${plain.id}`).set('Authorization', authed(staffToken));
    expect(removed.status).toBe(200);

    const ids = (res: request.Response) => res.body.data.map((i: { id: string }) => i.id);
    const asStudent = await request(app)
      .get('/api/v1/cafeteria/menu')
      .set('Authorization', authed(student.accessToken))
      .query({ search: tag, includeArchived: 'true' });
    expect(ids(asStudent)).not.toContain(plain.id);

    const asStaff = await request(app)
      .get('/api/v1/cafeteria/menu')
      .set('Authorization', authed(staffToken))
      .query({ search: tag, includeArchived: 'true' });
    expect(ids(asStaff)).toContain(plain.id);

    const restored = await request(app)
      .patch(`/api/v1/cafeteria/menu/${plain.id}`)
      .set('Authorization', authed(staffToken))
      .send({ isArchived: false, isAvailable: true });
    expect(restored.status).toBe(200);
    const after = await request(app).get('/api/v1/cafeteria/menu').query({ search: tag });
    expect(ids(after)).toContain(plain.id);
  });
});

describe('consistency', () => {
  it('restores stock only once when a cancel is sent twice at the same time', async () => {
    const item = await prisma.menuItem.create({ data: { name: `Race ${tag}`, price: 5, category: 'SNACKS', stock: 5 } });
    try {
      const student = await createStudent();
      const placed = await order(student.accessToken, item.id, 2);
      expect(placed.status).toBe(201);

      const results = await Promise.all([
        setStatus(student.accessToken, placed.body.data.id, 'CANCELLED'),
        request(app).patch(`/api/v1/cafeteria/orders/${placed.body.data.id}/status`).set('Authorization', authed(staffToken)).send({ status: 'CANCELLED', reason: 'Test' }),
      ]);
      expect(results.map(r => r.status).sort()).toEqual([200, 409]);
      expect((await prisma.menuItem.findUnique({ where: { id: item.id } }))?.stock).toBe(5);
    } finally {
      extraItems.push(item.id);
    }
  });

  it('keeps a dish with no portions unavailable even if staff try to switch it on', async () => {
    const item = await prisma.menuItem.create({ data: { name: `Empty ${tag}`, price: 5, category: 'SNACKS', stock: 0, isAvailable: false } });
    try {
      const res = await request(app)
        .patch(`/api/v1/cafeteria/menu/${item.id}`)
        .set('Authorization', authed(staffToken))
        .send({ isAvailable: true });
      expect(res.status).toBe(200);
      expect(res.body.data.isAvailable).toBe(false);
    } finally {
      extraItems.push(item.id);
    }
  });

  it('adds an online order to history as soon as staff accept it', async () => {
    const student = await createStudent();
    const open = await order(student.accessToken, plain.id);
    const done = await order(student.accessToken, plain.id);
    await setStatus(student.accessToken, done.body.data.id, 'CANCELLED');

    const ids = async (filters: Record<string, string>) =>
      (
        await request(app)
          .get('/api/v1/cafeteria/orders')
          .set('Authorization', authed(staffToken))
          .query({ all: 'true', ...filters, limit: 100 })
      ).body.data.map((o: { id: string }) => o.id);

    const board = await ids({ active: 'true' });
    expect(board).toContain(open.body.data.id);
    expect(board).not.toContain(done.body.data.id);
    const history = await ids({ history: 'true' });
    expect(history).toContain(done.body.data.id);
    expect(history).not.toContain(open.body.data.id);
    expect((await setStatus(staffToken, open.body.data.id, 'ACCEPTED')).status).toBe(200);
    expect(await ids({ history: 'true', status: 'ACCEPTED' })).toContain(open.body.data.id);
    expect(await ids({ active: 'false' })).not.toContain(open.body.data.id);
  });
});
