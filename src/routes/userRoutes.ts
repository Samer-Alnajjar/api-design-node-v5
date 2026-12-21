import {Router} from 'express';
import { validate } from '../middleware/validation.ts';
// Schemas moved to src/validation/schemas.ts and are now built from the DB tables.
import { idParamsSchema, updateUserSchema } from '../validation/schemas.ts';

const router = Router();

router.get('/', (req, res) => {
    res.status(200).json({message: 'users list'})
})

// When a /me route is added, register it ABOVE /:id, or "me" is treated as an id.
router.get('/:id', validate('params', idParamsSchema), (req, res) => {
    res.status(200).json({message: `user ${res.locals.params.id}`})
})

router.put('/:id', validate('params', idParamsSchema), validate('body', updateUserSchema), (req, res ) => {
    res.status(200).json({message: `user ${res.locals.params.id} updated`})
})

router.delete('/:id', validate('params', idParamsSchema), (req, res ) => {
    res.status(204).end() // 204 = No Content, same as habits
})

export default router;
