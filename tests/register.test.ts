import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import { jwtVerify } from 'jose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../env.ts';
import { TOKEN_AUDIENCE, TOKEN_ISSUER } from '../src/auth/accessToken.ts';
import { db, pool } from '../src/db/connection.ts';
import { users } from '../src/db/schema.ts';
import app from '../src/server.ts';

// These tests use the REAL test database (docker compose up -d). WHY: the protection
// against duplicates lives in PostgreSQL, so a mock could not prove that it works.
// The rate limit is 10 per hour per IP, so keep valid sign-ups in this file under 10.

const DOMAIN = 'register-test.example.com'; // marks the rows this file may delete
const PASSWORD = 'seven purple otters';

const newUser = () => {
    const id = randomUUID().slice(0, 8);
    return { email: `${id}@${DOMAIN}`, username: `register-test-${id}`, password: PASSWORD };
};
const signUp = (body: object) => request(app).post('/api/auth/register').send(body);
const fieldsOf = (res: request.Response) => res.body.details.map((d: { field: string }) => d.field);

beforeAll(() => {
    // These tests delete rows, so never run them against the dev database.
    const { pathname } = new URL(env.DATABASE_URL);
    if (!pathname.endsWith('_test')) throw new Error(`Refusing to run: "${pathname}" is not a test database`);
});
afterEach(async () => {
    await db.delete(users).where(like(users.email, `%@${DOMAIN}`));
});
afterAll(() => pool.end());

describe('POST /api/auth/register', () => {
    it('creates the user, hashes the password and returns only safe fields', async () => {
        const body = newUser();
        const clientId = randomUUID();
        const res = await signUp({ ...body, id: clientId, passwordHash: 'from-client' });

        expect(res.status).toBe(201);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(Object.keys(res.body).sort()).toEqual(['message', 'token', 'user']);
        expect(res.body.user).toEqual({ id: expect.any(String), email: body.email, username: body.username });
        expect(res.body.user.id).not.toBe(clientId); // extra fields are ignored

        const [row] = await db.select().from(users).where(eq(users.email, body.email));
        expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    });

    it('returns a token for the new user that expires in 15 minutes', async () => {
        const res = await signUp(newUser());
        const { payload } = await jwtVerify(res.body.token, new TextEncoder().encode(env.JWT_SECRET), {
            algorithms: ['HS256'], issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE,
        });
        expect(payload.sub).toBe(res.body.user.id);
        expect(payload.exp! - payload.iat!).toBe(15 * 60);
        expect(Object.keys(payload).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'sub']); // no private data
    });

    it('returns 409 for a used email (any capitals) or a used username', async () => {
        const first = newUser();
        expect((await signUp(first)).status).toBe(201);

        const sameEmail = await signUp({ ...newUser(), email: first.email.toUpperCase() });
        const sameUsername = await signUp({ ...newUser(), username: first.username });
        expect(sameEmail.status).toBe(409);
        expect(sameUsername.status).toBe(409);
        expect(sameEmail.body).toEqual(sameUsername.body); // doesn't say which one exists
    });

    it('creates one user when two identical requests arrive together', async () => {
        const body = newUser();
        const results = await Promise.all([signUp(body), signUp(body)]);
        expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    });

    it.each([
        ['14 characters', 'a'.repeat(7) + 'b'.repeat(7)],
        ['129 characters', 'ab'.repeat(64) + 'c'],
        ['a common password', 'PasswordPassword'],
    ])('rejects %s', async (_name, password) => {
        const res = await signUp({ ...newUser(), password });
        expect(res.status).toBe(400);
        expect(fieldsOf(res)).toEqual(['password']);
        expect(JSON.stringify(res.body)).not.toContain(password); // never echo it back
    });

    it('rejects a password equal to the email or username', async () => {
        const body = newUser();
        for (const password of [body.email.toUpperCase(), body.username]) {
            const res = await signUp({ ...body, password });
            expect(res.status).toBe(400);
            expect(fieldsOf(res)).toEqual(['password']);
        }
    });
});
