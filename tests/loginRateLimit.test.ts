import request from 'supertest';
import { expect, it, vi } from 'vitest';

// In its own file: the counters are kept in memory, so using them up would break other tests.
// The fake select never finds a user, so every login fails with 401.
vi.mock('../src/db/connection.ts', () => {
    const db = { select: () => ({ from: () => ({ where: async () => [] }) }) };
    return { checkDatabase: async () => {}, pool: {}, db, default: db };
});

import app from '../src/server.ts';

const login = (email: string) =>
    request(app)
        .post('/api/auth/login')
        .set('Origin', 'https://app.example.com')
        .send({ email, password: 'wrong password' });

// One test, because both limits count the same requests.
it('blocks the 6th failure for one account and the 21st from one IP', async () => {
    for (let i = 0; i < 5; i++) expect((await login('sam@example.com')).status).toBe(401);

    const sixth = await login('SAM@example.com'); // capitals don't give extra attempts
    expect(sixth.status).toBe(429);
    expect(sixth.body).toEqual({ error: 'Too many attempts, try again later' });

    // 6 failures so far. Other accounts still work, until this IP reaches 20.
    for (let i = 7; i <= 20; i++) expect((await login(`user${i}@example.com`)).status).toBe(401);
    expect((await login('user21@example.com')).status).toBe(429);
});
