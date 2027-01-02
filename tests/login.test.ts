import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import { jwtVerify } from 'jose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../env.ts';
import { TOKEN_AUDIENCE, TOKEN_ISSUER } from '../src/auth/accessToken.ts';
import { hashPassword } from '../src/auth/passwords.ts';
import { sha256 } from '../src/auth/secrets.ts';
import { db, pool } from '../src/db/connection.ts';
import { refreshTokens, users } from '../src/db/schema.ts';
import app from '../src/server.ts';

// These tests use the REAL test database (docker compose up -d). WHY: "each refresh token
// works once" is guaranteed by PostgreSQL, so a mock could not prove it.
// The limit is 20 failed logins per IP, so keep wrong logins in this file under 20.

const DOMAIN = 'login-test.example.com'; // marks the rows this file may delete
const PASSWORD = 'seven purple otters';
const ORIGIN = 'https://app.example.com'; // allowed in vitest.config.ts

// WHY not through /register: that route allows only 10 sign-ups per hour.
const createUser = async () => {
    const id = randomUUID().slice(0, 8);
    const [user] = await db
        .insert(users)
        .values({ email: `${id}@${DOMAIN}`, username: `login-test-${id}`, passwordHash: await hashPassword(PASSWORD) })
        .returning({ id: users.id, email: users.email, username: users.username });
    return user;
};

const login = (email: string, password = PASSWORD) =>
    request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ email, password });

// WHY set the cookie by hand: the test client won't send a Secure cookie over plain HTTP.
const post = (path: 'refresh' | 'logout', cookie?: string) => {
    const req = request(app).post(`/api/auth/${path}`).set('Origin', ORIGIN);
    return cookie === undefined ? req : req.set('Cookie', `refresh=${cookie}`);
};

const setCookieOf = (res: request.Response) => String(res.headers['set-cookie']);
const cookieOf = (res: request.Response) => /refresh=([^;]*)/.exec(setCookieOf(res))![1];

beforeAll(() => {
    // These tests delete rows, so never run them against the dev database.
    const { pathname } = new URL(env.DATABASE_URL);
    if (!pathname.endsWith('_test')) throw new Error(`Refusing to run: "${pathname}" is not a test database`);
});
afterEach(async () => {
    await db.delete(users).where(like(users.email, `%@${DOMAIN}`)); // refresh tokens go with them
});
afterAll(() => pool.end());

describe('POST /api/auth/login', () => {
    it('returns a token and only safe user fields', async () => {
        const user = await createUser();
        const res = await login(user.email);

        expect(res.status).toBe(200);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.body).toEqual({ message: 'Login successful', token: expect.any(String), user });

        const { payload } = await jwtVerify(res.body.token, new TextEncoder().encode(env.JWT_SECRET), {
            algorithms: ['HS256'], issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE,
        });
        expect(payload.sub).toBe(user.id);
    });

    it('accepts the email with capitals and spaces', async () => {
        const user = await createUser();
        expect((await login(`  ${user.email.toUpperCase()} `)).status).toBe(200);
    });

    it('sets a protected cookie and stores only its hash', async () => {
        const user = await createUser();
        const res = await login(user.email);

        for (const part of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/api/auth', 'Max-Age=604800']) {
            expect(setCookieOf(res)).toContain(part);
        }
        const rows = await db.select().from(refreshTokens).where(eq(refreshTokens.userId, user.id));
        expect(rows).toHaveLength(1);
        expect(rows[0].tokenHash).toBe(sha256(cookieOf(res)));
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
        const user = await createUser();
        const wrongPassword = await login(user.email, 'wrong password');
        const unknownEmail = await login(`nobody@${DOMAIN}`);

        expect(wrongPassword.status).toBe(401);
        expect(unknownEmail.status).toBe(401);
        expect(wrongPassword.body).toEqual({ error: 'Invalid email or password' });
        expect(unknownEmail.body).toEqual(wrongPassword.body);
        expect(wrongPassword.headers['set-cookie']).toBeUndefined();
    });

    it('does not trim the password', async () => {
        const user = await createUser();
        expect((await login(user.email, `${PASSWORD} `)).status).toBe(401);
    });
});

describe('POST /api/auth/refresh', () => {
    it('returns a new access token and a new cookie', async () => {
        const user = await createUser();
        const first = cookieOf(await login(user.email));
        const res = await post('refresh', first);

        expect(res.status).toBe(200);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.body).toEqual({ token: expect.any(String) });
        expect(cookieOf(res)).not.toBe(first);
        expect((await post('refresh', cookieOf(res))).status).toBe(200); // the new one works
    });

    it('ends the whole session when a token is used twice', async () => {
        const user = await createUser();
        const first = cookieOf(await login(user.email));
        const second = cookieOf(await post('refresh', first));

        expect((await post('refresh', first)).status).toBe(401); // second use
        expect((await post('refresh', second)).status).toBe(401); // the newest one stopped too
    });

    it('lets only one of two simultaneous requests win', async () => {
        const user = await createUser();
        const cookie = cookieOf(await login(user.email));
        const results = await Promise.all([post('refresh', cookie), post('refresh', cookie)]);
        expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    });

    it('rejects an expired token and clears the cookie', async () => {
        const user = await createUser();
        const cookie = cookieOf(await login(user.email));
        await db.update(refreshTokens).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(refreshTokens.userId, user.id));

        const res = await post('refresh', cookie);
        expect(res.status).toBe(401);
        expect(cookieOf(res)).toBe('');
        expect(setCookieOf(res)).toContain('Path=/api/auth');
    });

    it.each([
        ['no cookie', undefined],
        ['an unknown token', 'made-up'],
        ['a JSON cookie', 'j:{"a":1}'], // cookie-parser turns this into an object
    ])('answers 401 for %s', async (_name, cookie) => {
        expect((await post('refresh', cookie)).status).toBe(401);
    });
});

describe('POST /api/auth/logout', () => {
    it('ends this session but not the one on another device', async () => {
        const user = await createUser();
        const laptop = cookieOf(await login(user.email));
        const phone = cookieOf(await login(user.email));

        const res = await post('logout', laptop);
        expect(res.status).toBe(204);
        expect(cookieOf(res)).toBe('');

        expect((await post('refresh', laptop)).status).toBe(401);
        expect((await post('refresh', phone)).status).toBe(200);
    });

    it('leaves no working token when a refresh runs at the same time', async () => {
        const user = await createUser();
        const cookie = cookieOf(await login(user.email));
        await Promise.all([post('refresh', cookie), post('logout', cookie)]);

        const rows = await db.select().from(refreshTokens).where(eq(refreshTokens.userId, user.id));
        expect(rows.every((row) => row.revoked)).toBe(true);
    });

    it('answers 204 without a cookie', async () => {
        expect((await post('logout')).status).toBe(204);
    });
});
