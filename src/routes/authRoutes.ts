import {Router} from 'express';
import { z } from 'zod';
import { validateBody } from '../middleware/validation.ts';

const router = Router();

// Only the fields a client may send. id, timestamps etc. are never accepted from the body.
const registerSchema = z.object({
    email: z.email().max(255),
    username: z.string().min(3).max(255),
    password: z.string().min(8).max(255),
    firstName: z.string().max(50).optional(),
    lastName: z.string().max(50).optional(),
});

const loginSchema = z.object({
    email: z.email(),
    password: z.string().min(1),
});

router.post('/register', validateBody(registerSchema), (req, res) => {
    res.status(201).json({
        message: 'User registered successfully',
    })
})

router.post('/login', validateBody(loginSchema), (req, res) => {
    res.status(200).json({
        message: 'User logged in successfully',
    })
})

export default router;
