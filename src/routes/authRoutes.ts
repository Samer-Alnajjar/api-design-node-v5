import {Router} from 'express';
import { validate } from '../middleware/validation.ts';
// Schemas moved to src/validation/schemas.ts and are now built from the DB tables.
import { registerSchema, loginSchema } from '../validation/schemas.ts';

const router = Router();

router.post('/register', validate('body', registerSchema), (req, res) => {
    res.status(201).json({
        message: 'User registered successfully',
    })
})

router.post('/login', validate('body', loginSchema), (req, res) => {
    res.status(200).json({
        message: 'User logged in successfully',
    })
})

export default router;
