import { eq } from 'drizzle-orm';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import { signAccessToken } from '../auth/accessToken.ts';
import { hashPassword, verifyPassword } from '../auth/passwords.ts';
import {
    issueRefreshToken, REFRESH_MS, revokeFamilyByToken, rotateRefreshToken,
} from '../auth/refreshTokens.ts';
import { db } from '../db/connection.ts';
import { users } from '../db/schema.ts';
import type { LoginInput, RegisterInput } from '../validation/schemas.ts';

const REFRESH_COOKIE = 'refresh';

const refreshCookieOptions: CookieOptions = {
    httpOnly: true, // WHY: scripts on the page can't read it, so an XSS attack can't copy it
    secure: true, // WHY: sent only over HTTPS. Chrome and Firefox also allow localhost
    sameSite: 'strict', // WHY: the browser doesn't send it with requests from other sites
    path: '/api/auth', // WHY: refresh AND logout need it; no other route should receive it
};

const setRefreshCookie = (res: Response, token: string) =>
    res.cookie(REFRESH_COOKIE, token, { ...refreshCookieOptions, maxAge: REFRESH_MS });

// WHY the same options again: the browser only removes a cookie if the path matches.
const clearRefreshCookie = (res: Response) => res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);

// WHY check the type: cookie-parser turns a value starting with "j:" into an object, and
// hashing an object would throw (a 500 instead of a 401).
const readRefreshCookie = (req: Request): string | undefined => {
    const value: unknown = req.cookies[REFRESH_COOKIE];
    return typeof value === 'string' && value !== '' ? value : undefined;
};

// No try/catch: Express 5 passes a rejected async handler to errorHandler, which
// answers 500 without leaking details.
export const register: RequestHandler = async (req, res) => {
    // Take the plain password out first, so it can't be stored or returned by accident.
    const { password, ...profile } = req.body as RegisterInput; // checked by validate()
    const passwordHash = await hashPassword(password);

    // WHY no "is this email taken?" query first: two requests could both see "no" and both
    // insert. The unique constraints decide in one statement; a conflict returns no row.
    const [user] = await db
        .insert(users)
        .values({ ...profile, passwordHash })
        .onConflictDoNothing()
        // WHY list the fields: a bare .returning() would include passwordHash.
        .returning({ id: users.id, email: users.email, username: users.username });

    if (!user) {
        // One message for both cases, so we don't say which of the two exists.
        res.status(409).json({ error: 'Email or username is already in use' });
        return;
    }

    const token = await signAccessToken(user.id);
    res.set('Cache-Control', 'no-store'); // the body holds a token: never cache it
    res.status(201).json({ message: 'User registered successfully', user, token });
};

export const login: RequestHandler = async (req, res) => {
    const { email, password } = req.body as LoginInput; // checked by validate()

    const [user] = await db
        .select({ id: users.id, email: users.email, username: users.username, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.email, email));

    // WHY before checking `user`: the slow check must run for unknown emails too, or the
    // response time would show which emails have accounts.
    const valid = await verifyPassword(user?.passwordHash, password);
    if (!user || !valid) {
        // WHY one vague message: "no such user" would also tell a stranger who has an account.
        res.status(401).json({ error: 'Invalid email or password' });
        return;
    }

    const token = await signAccessToken(user.id);
    setRefreshCookie(res, await issueRefreshToken(user.id)); // a new login = a new family
    res.set('Cache-Control', 'no-store'); // the body holds a token: never cache it
    res.json({
        message: 'Login successful',
        token,
        // WHY list the fields: sending `user` would include passwordHash.
        user: { id: user.id, email: user.email, username: user.username },
    });
};

// Called by the client when the access token expires, and when the page loads.
export const refresh: RequestHandler = async (req, res) => {
    const oldToken = readRefreshCookie(req);
    const session = oldToken ? await rotateRefreshToken(oldToken) : null;
    if (!session) {
        clearRefreshCookie(res); // it will never work again, so don't keep sending it
        res.status(401).json({ error: 'Please log in again' });
        return;
    }

    const token = await signAccessToken(session.userId);
    setRefreshCookie(res, session.refreshToken);
    res.set('Cache-Control', 'no-store');
    res.json({ token });
};

// The access token can't be cancelled: it still works until it expires (15 minutes at most).
export const logout: RequestHandler = async (req, res) => {
    const token = readRefreshCookie(req);
    // WHY both steps: clearing only the cookie would leave a copied token working.
    if (token) await revokeFamilyByToken(token); // 1. end the session in the database
    clearRefreshCookie(res); // 2. remove the cookie from the browser
    res.status(204).end(); // also without a cookie: the result is the same, "logged out"
};
