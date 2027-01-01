import {Router} from 'express';
import { register } from '../controllers/authController.ts';
import { registerPerIp } from '../middleware/rateLimits.ts';
import { validate } from '../middleware/validation.ts';
// Schemas moved to src/validation/schemas.ts and are now built from the DB tables.
import { registerSchema, loginSchema } from '../validation/schemas.ts';

const router = Router();

// WHY the limiter comes after validate: a typo (400) costs us almost nothing, so it
// shouldn't use up a real user's attempts. Only requests that reach hashing count.
// No CSRF guard: this route doesn't use a cookie to identify the user.
router.post('/register', validate('body', registerSchema), registerPerIp, register)

router.post('/login', validate('body', loginSchema), (req, res) => {
    res.status(200).json({
        message: 'User logged in successfully',
    })
})

export default router;
