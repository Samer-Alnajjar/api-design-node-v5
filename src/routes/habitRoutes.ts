import { Router } from 'express';
import { validate } from '../middleware/validation.ts';
// Schemas moved to src/validation/schemas.ts and are now built from the DB tables.
import { idParamsSchema, createHabitSchema, completeHabitSchema } from '../validation/schemas.ts';

const router = Router();

router.get('/', (req, res) => {
    res.status(200).json({
        message: 'Habits fetched successfully',
    });
});

router.get('/:id', validate('params', idParamsSchema), (req, res) => {
    res.status(200).json({
        message: `Habit ${res.locals.params.id} fetched successfully`,
    });
});

router.post('/', validate('body', createHabitSchema), (req, res) => {
    res.status(201).json({
        message: 'Habit created successfully',
    });
});

router.delete('/:id', validate('params', idParamsSchema), (req, res) => {
    res.status(204).end(); // 204 = No Content: a body would be discarded
});

router.post('/:id/complete', validate('params', idParamsSchema), validate('body', completeHabitSchema), (req, res) => {
    res.status(200).json({
        message: `Habit ${res.locals.params.id} completed successfully`,
    });
});

export default router;
