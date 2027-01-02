import request from 'supertest';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Route tests never touch a real database.
vi.mock('../src/db/connection.ts', () => ({
    checkDatabase: vi.fn(),
    pool: {},
    db: {},
    default: {},
}));

import app from '../src/server.ts';
import { checkDatabase } from '../src/db/connection.ts';

const uuid = '0b7c1a8e-5a52-4b1f-9d3e-2f8a6c4e1d90';

describe('health', () => {
    beforeEach(() => {
        vi.mocked(checkDatabase).mockResolvedValue(undefined);
    });

    it('GET /health/live returns 200 JSON without checking the database', async () => {
        const res = await request(app).get('/health/live');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/json/);
        expect(res.body).toEqual({ status: 'ok' });
        expect(checkDatabase).not.toHaveBeenCalled();
    });

    it('GET /health/ready returns 200 when the database answers', async () => {
        const res = await request(app).get('/health/ready');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: 'ready' });
    });

    it('GET /health/ready returns 503 with no details when the database fails', async () => {
        vi.mocked(checkDatabase).mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
        const res = await request(app).get('/health/ready');
        expect(res.status).toBe(503);
        expect(res.headers['content-type']).toMatch(/json/);
        expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
    });

    it('GET /health/ready returns 503 when the database hangs past 1 second', async () => {
        vi.mocked(checkDatabase).mockReturnValue(new Promise(() => {}));
        const res = await request(app).get('/health/ready');
        expect(res.status).toBe(503);
        expect(res.body).toEqual({ status: 'not ready' });
    });
});

describe('errors', () => {
    it('unknown /api path returns 404 JSON', async () => {
        const res = await request(app).get('/api/nope');
        expect(res.status).toBe(404);
        expect(res.headers['content-type']).toMatch(/json/);
        expect(res.body.error).toBe('Not Found');
    });

    it('malformed JSON returns 400 JSON without parser details', async () => {
        const res = await request(app)
            .post('/api/habits')
            .set('Content-Type', 'application/json')
            .send('{bad');
        expect(res.status).toBe(400);
        expect(res.headers['content-type']).toMatch(/json/);
        expect(res.body).toEqual({ error: 'Bad Request' });
    });

    it('unknown non-API path returns 404 JSON, not HTML', async () => {
        const res = await request(app).get('/nope');
        expect(res.status).toBe(404);
        expect(res.headers['content-type']).toMatch(/json/);
    });

    it('non-JSON body returns 415', async () => {
        const res = await request(app)
            .post('/api/habits')
            .set('Content-Type', 'text/plain')
            .send('{"name":"x"}');
        expect(res.status).toBe(415);
        expect(res.headers['content-type']).toMatch(/json/);
    });

    it('POST without a body is not a 415', async () => {
        const res = await request(app).post(`/api/habits/${uuid}/complete`);
        expect(res.status).not.toBe(415);
    });
});

describe('id params', () => {
    it.each([
        ['GET', `/api/habits/abc`],
        ['DELETE', `/api/habits/12`],
        ['POST', `/api/habits/12/complete`],
        ['GET', `/api/users/abc`],
        ['PUT', `/api/users/abc`],
        ['DELETE', `/api/users/12`],
    ])('%s %s with a non-UUID id returns 400', async (method, path) => {
        const res = await request(app)[method.toLowerCase() as 'get'](path).send({ username: 'valid' });
        expect(res.status).toBe(400);
        expect(res.body.error).toBe('Invalid params');
    });

    it('GET /api/habits/:id with a UUID returns 200', async () => {
        const res = await request(app).get(`/api/habits/${uuid}`);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/json/);
    });
});

describe('habits', () => {
    it('POST /api/habits without a name returns 400', async () => {
        const res = await request(app).post('/api/habits').send({});
        expect(res.status).toBe(400);
        expect(res.body.details[0].field).toBe('name');
    });

    // The length comes from habits.name varchar(100) in src/db/schema.ts (drizzle-zod),
    // not from a hand-written rule, so it can't drift from the database.
    it('POST /api/habits with a name longer than the DB column returns 400', async () => {
        const res = await request(app).post('/api/habits').send({ name: 'x'.repeat(101) });
        expect(res.status).toBe(400);
        expect(res.body.details[0].field).toBe('name');
    });

    it('POST /api/habits/:id/complete accepts an empty body', async () => {
        const res = await request(app).post(`/api/habits/${uuid}/complete`).send({});
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/json/);
    });

    it('POST /api/habits/:id/complete rejects a non-string note', async () => {
        const res = await request(app).post(`/api/habits/${uuid}/complete`).send({ note: 123 });
        expect(res.status).toBe(400);
        expect(res.body.details[0].field).toBe('note');
    });

    it('DELETE /api/habits/:id returns 204 with no body', async () => {
        const res = await request(app).delete(`/api/habits/${uuid}`);
        expect(res.status).toBe(204);
        expect(res.text).toBe('');
    });
});

describe('users', () => {
    it('PUT /api/users/:id rejects an empty body', async () => {
        const res = await request(app).put(`/api/users/${uuid}`).send({});
        expect(res.status).toBe(400);
        expect(res.body.error).toBe('Validation failed');
    });

    it('PUT /api/users/:id rejects fields that may not be changed here', async () => {
        const res = await request(app).put(`/api/users/${uuid}`).send({ password: 'hunter22hunter22' });
        expect(res.status).toBe(400);
    });

    it('PUT /api/users/:id accepts a profile change', async () => {
        const res = await request(app).put(`/api/users/${uuid}`).send({ firstName: 'Sam' });
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/json/);
    });

    it('DELETE /api/users/:id returns 204 with no body', async () => {
        const res = await request(app).delete(`/api/users/${uuid}`);
        expect(res.status).toBe(204);
        expect(res.text).toBe('');
    });
});

describe('auth', () => {
    it('POST /api/auth/register rejects an invalid email and short password', async () => {
        const res = await request(app).post('/api/auth/register').send({ email: 'nope', username: 'sam', password: 'short' });
        expect(res.status).toBe(400);
        const fields = res.body.details.map((d: { field: string }) => d.field);
        expect(fields).toEqual(expect.arrayContaining(['email', 'password']));
    });

    // Successful sign-ups are tested against a real database in register.test.ts.

    it('POST /api/auth/login requires email and password', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .set('Origin', 'https://app.example.com')
            .send({ email: 'sam@example.com' });
        expect(res.status).toBe(400);
        expect(res.body.details[0].field).toBe('password');
    });

    // Successful logins are tested against a real database in login.test.ts.

    it.each(['login', 'refresh', 'logout'])('POST /api/auth/%s is blocked for other or unknown origins', async (path) => {
        const url = `/api/auth/${path}`;
        const noOrigin = await request(app).post(url);
        const evil = await request(app).post(url).set('Origin', 'https://app.example.com.evil.net');
        expect(noOrigin.status).toBe(403);
        expect(evil.status).toBe(403);
    });
});

describe('cors', () => {
    it('does not allow a random origin in the test stage', async () => {
        const res = await request(app).get('/api/habits').set('Origin', 'https://evil.example');
        expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('allows a listed origin to use cookies', async () => {
        const res = await request(app).get('/api/habits').set('Origin', 'https://app.example.com');
        expect(res.headers['access-control-allow-origin']).toBe('https://app.example.com');
        expect(res.headers['access-control-allow-credentials']).toBe('true');
    });
});
