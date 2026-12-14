import {Router} from 'express';
import { z } from 'zod';
import { validateBody, validateParams } from '../middleware/validation.ts';
import { idParamsSchema } from '../middleware/schemas.ts';

const router = Router();

// Profile fields a user may change. Password and email changes deserve their own
// endpoints (re-auth, verification), so they are not accepted here.
const updateUserSchema = z
    .object({
        username: z.string().min(3).max(255),
        firstName: z.string().max(50),
        lastName: z.string().max(50),
    })
    .partial()
    .strict() // unknown fields (e.g. "password", "id") are a 400, not silently ignored
    .refine((body) => Object.keys(body).length > 0, { message: 'At least one field is required' });

router.get('/', (req, res) => {
    res.status(200).json({message: 'users list'})
})

// When a /me route is added, register it ABOVE /:id, or "me" is treated as an id.
router.get('/:id', validateParams(idParamsSchema), (req, res) => {
    res.status(200).json({message: `user ${req.params.id}`})
})

router.put('/:id', validateParams(idParamsSchema), validateBody(updateUserSchema), (req, res ) => {
    res.status(200).json({message: `user ${req.params.id} updated`})
})

router.delete('/:id', validateParams(idParamsSchema), (req, res ) => {
    res.status(204).end() // 204 = No Content, same as habits
})

export default router;
