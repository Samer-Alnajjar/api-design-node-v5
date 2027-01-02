import {Router} from 'express';
import cookieParser from 'cookie-parser';
import { login, logout, refresh, register } from '../controllers/authController.ts';
import { csrfGuard } from '../middleware/csrfGuard.ts';
import { loginPerAccount, loginPerIp, registerPerIp } from '../middleware/rateLimits.ts';
import { validate } from '../middleware/validation.ts';
// Schemas moved to src/validation/schemas.ts and are now built from the DB tables.
import { registerSchema, loginSchema } from '../validation/schemas.ts';

const router = Router();

// WHY the limiter comes after validate: a typo (400) costs us almost nothing, so it
// shouldn't use up a real user's attempts. Only requests that reach hashing count.
// No CSRF guard: this route doesn't use a cookie to identify the user.
router.post('/register', validate('body', registerSchema), registerPerIp, register)

// WHY this order:
// 1. csrfGuard: cheapest check. It stops another site from signing the user in to the
//    attacker's account without them noticing.
// 2. loginPerIp: before validate, so it counts every failed request, invalid ones too.
// 3. validate: cleans the email, which the next limiter uses as its key.
// 4. loginPerAccount: before the handler, so a blocked request never reaches slow hashing.
router.post('/login', csrfGuard, loginPerIp, validate('body', loginSchema), loginPerAccount, login)

// WHY csrfGuard: the browser sends the cookie by itself, so check who started the request.
// WHY cookieParser only here: Express can't read cookies alone, and no other route needs them.
// WHY POST and not GET: both change data, and a plain link can trigger a GET.
router.post('/refresh', csrfGuard, cookieParser(), refresh)
router.post('/logout', csrfGuard, cookieParser(), logout)

export default router;
