import { rateLimit } from 'express-rate-limit';

// WHY: slows down mass account creation, checking which emails are registered (the 409),
// and wasting our CPU on password hashing. Successful sign-ups count too.
//
// Before deploying:
// - counters live in this process's memory: they reset on restart and aren't shared
//   between servers. Several servers need a shared store such as Redis.
// - behind a proxy, set Express's 'trust proxy', or every user shares the proxy's IP.
export const registerPerIp = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    limit: 10,
    standardHeaders: 'draft-8', // tells the client how many attempts are left
    legacyHeaders: false,
    message: { error: 'Too many attempts, try again later' },
});

// WHY two login limits: they stop different attacks.
// - per IP: one attacker trying many accounts;
// - per account: many IPs trying one account.
// WHY skip successful requests: signing in correctly should never use up attempts.
const failedLogins = {
    windowMs: 15 * 60 * 1000, // 15 minutes
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts, try again later' },
} as const;

export const loginPerIp = rateLimit({ ...failedLogins, limit: 20 });

// Must run after validate('body', loginSchema): the email is then clean, so "Sam@x.com" and
// "sam@x.com" share one counter. Unknown emails count too, or the limit would reveal them.
// Trade-off: a stranger can block someone's login for 15 minutes by typing wrong passwords.
export const loginPerAccount = rateLimit({
    ...failedLogins,
    limit: 5,
    keyGenerator: (req) => req.body.email,
});
