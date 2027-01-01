import request from 'supertest';
import { expect, it, vi } from 'vitest';

// In its own file: the counter is kept in memory, so using it up would break other tests.
// The fake insert always returns no row, which the handler treats as a conflict (409).
vi.mock('../src/db/connection.ts', () => {
    const db = { insert: () => ({ values: () => ({ onConflictDoNothing: () => ({ returning: async () => [] }) }) }) };
    return { checkDatabase: async () => {}, pool: {}, db, default: db };
});

import app from '../src/server.ts';

const signUp = (password: string) =>
    request(app).post('/api/auth/register').send({ email: 'sam@example.com', username: 'sam', password });

it('blocks the 11th attempt, and invalid requests do not count', async () => {
    expect((await signUp('short')).status).toBe(400);

    for (let i = 0; i < 10; i++) expect((await signUp('seven purple otters')).status).toBe(409);

    const res = await signUp('seven purple otters');
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: 'Too many attempts, try again later' });
});
