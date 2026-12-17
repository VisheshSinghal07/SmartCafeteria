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

const today = async () => (await request(app).get(`${api}/stats`).set('Authorization', authed(staff.accessToken))).body.data.today;

describe('today’s figures', () => {
  it('count money only once an order is paid, and drop cancelled orders', async () => {
    const menu = await request(app).get(`${api}/menu`);
    const dish = menu.body.data.find((m: any) => m.isAvailable && m.stock === null);
    const before = await today();
    const placed = await request(app)
      .post(`${api}/orders`)
      .set('Authorization', authed(student.accessToken))
      .send({ orderType: 'PICKUP', items: [{ menuItemId: dish.id, quantity: 1 }] });
    const setStatus = (body: object) =>
      request(app).patch(`${api}/orders/${placed.body.data.id}/status`).set('Authorization', authed(staff.accessToken)).send(body);

    const unpaid = await today();
    expect(unpaid.orders).toBe(before.orders + 1);
    expect(unpaid.revenue).toBeCloseTo(before.revenue);

    await setStatus({ status: 'PREPARING', paymentMethod: 'CASH' });
    expect((await today()).revenue).toBeCloseTo(before.revenue + dish.price);

    await setStatus({ status: 'CANCELLED', reason: 'Test' });
    const after = await today();
    expect(after.orders).toBe(before.orders);
    expect(after.revenue).toBeCloseTo(before.revenue);
  });
});
