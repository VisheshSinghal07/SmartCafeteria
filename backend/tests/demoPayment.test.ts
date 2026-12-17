import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { config } from '../src/config';
import { prisma } from '../src/config/db';
import { app, authed, createStudent, loginAsCafeteriaStaff, cleanupRegisteredUsers } from './helpers';

const api = '/api/v1/cafeteria';
let staff: Awaited<ReturnType<typeof loginAsCafeteriaStaff>>;
let student: Awaited<ReturnType<typeof createStudent>>;
const original = config.demoPayments;

beforeAll(async () => {
  staff = await loginAsCafeteriaStaff();
  student = await createStudent();
});

afterAll(async () => {
  config.demoPayments = original;
  await cleanupRegisteredUsers();
  await prisma.$disconnect();
});

const place = async (extra: object) => {
  const menu = await request(app).get(`${api}/menu`);
  const dish = menu.body.data.find((m: any) => m.isAvailable && m.stock === null);
  return request(app)
    .post(`${api}/orders`)
    .set('Authorization', authed(student.accessToken))
    .send({ orderType: 'PICKUP', items: [{ menuItemId: dish.id, quantity: 1 }], ...extra });
};

const slip = (id: string, token: string) => request(app).get(`${api}/orders/${id}/slip`).set('Authorization', authed(token));

describe('demo UPI and card payment', () => {
  it('is refused unless the server has it switched on', async () => {
    config.demoPayments = false;
    expect((await place({ demoPayment: 'UPI' })).status).toBe(400);
  });

  it('sends a paid order straight to the kitchen and marks it as demo money', async () => {
    config.demoPayments = true;
    const res = await place({ demoPayment: 'CARD' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'PREPARING', paymentMethod: 'CARD', demoPayment: true });
  });

  it('gives only staff the bill codes, and only for orders taken at the counter', async () => {
    config.demoPayments = true;
    const fromApp = (await place({ demoPayment: 'UPI' })).body.data;
    expect((await slip(fromApp.id, staff.accessToken)).status).toBe(409);
    const menu = await request(app).get(`${api}/menu`);
    const dish = menu.body.data.find((m: any) => m.isAvailable && m.stock === null);
    const counter = await request(app)
      .post(`${api}/orders/counter`)
      .set('Authorization', authed(staff.accessToken))
      .send({ requestId: randomUUID(), paymentMethod: 'UPI', items: [{ menuItemId: dish.id, quantity: 1 }] });
    expect(counter.status).toBe(201);
    expect((await slip(counter.body.data.id, student.accessToken)).status).toBe(403);
    const codes = await slip(counter.body.data.id, staff.accessToken);
    expect(codes.body.data.pickupPin).toMatch(/^\d{4}$/);
    expect(codes.body.data.handoverCode.startsWith('SC1.')).toBe(true);
    await prisma.order.delete({ where: { id: counter.body.data.id } });
  });
});
