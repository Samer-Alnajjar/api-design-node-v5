import type { RequestHandler } from 'express';
import { env } from '../../env.ts';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']); // these must never change data

// CSRF: another website makes the user's browser send a request to us, and the browser
// adds our cookie by itself.
// WHY check these headers: the browser sets them and page scripts can't change them, so
// they tell us which site the request really came from.
// WHY not rely on SameSite alone: it doesn't stop a hacked subdomain of our own site.
//
// Tools like curl and Postman don't send these headers: add an Origin from ALLOWED_ORIGINS.
export const csrfGuard: RequestHandler = (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    if (req.get('sec-fetch-site') === 'same-origin') return next();

    // WHY a full match: a partial check would accept "https://our-site.com.evil.net".
    const origin = req.get('origin');
    if (origin && env.ALLOWED_ORIGINS.includes(origin)) return next();

    res.status(403).json({ error: 'Request blocked' });
};
