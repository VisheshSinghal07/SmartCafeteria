import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { prisma } from '../src/config/db';
import { app, authed, createStudent, loginAsCafeteriaStaff, cleanupRegisteredUsers } from './helpers';

const api = '/api/v1/cafeteria';

afterAll(async () => {
  await cleanupRegisteredUsers();
  await prisma.$disconnect();
});

describe('rate limits', () => {
  it('stops one account from guessing pickup PINs without blocking other staff', async () => {
    const guesser = await loginAsCafeteriaStaff();
    const results: number[] = [];
    for (let i = 0; i < 17; i++) {
      const res = await request(app)
        .post(`${api}/handover/lookup`)
        .set('Authorization', authed(guesser.accessToken))
        .send({ pin: String(1000 + i) });
      results.push(res.status);
    }
    expect(results.slice(0, 15).every(status => status !== 429)).toBe(true);
    expect(results[16]).toBe(429);

    // Someone else on the same network address is unaffected.
    const other = await createStudent();
    const fine = await request(app).get(`${api}/menu`).set('Authorization', authed(other.accessToken));
    expect(fine.status).toBe(200);
  });
});
