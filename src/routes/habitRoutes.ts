import { Router } from 'express';
import { validateBody, validateParams } from '../middleware/validation.ts';
import { idParamsSchema } from '../middleware/schemas.ts';
import { z } from 'zod';

const router = Router();

const createHabitSchema = z.object({
    name: z.string().min(1),
});

// Completing a habit creates an entry, which only has an optional note.
const completeHabitSchema = z.object({
    note: z.string().max(500).optional(),
});

router.get('/', (req, res) => {
    res.status(200).json({
        message: 'Habits fetched successfully',
    });
});

router.get('/:id', validateParams(idParamsSchema), (req, res) => {
    res.status(200).json({
        message: `Habit ${req.params.id} fetched successfully`,
    });
});

router.post('/', validateBody(createHabitSchema), (req, res) => {
    res.status(201).json({
        message: 'Habit created successfully',
    });
});

router.delete('/:id', validateParams(idParamsSchema), (req, res) => {
    res.status(204).end(); // 204 = No Content: a body would be discarded
});

router.post('/:id/complete', validateParams(idParamsSchema), validateBody(completeHabitSchema), (req, res) => {
    res.status(200).json({
        message: `Habit ${req.params.id} completed successfully`,
    });
});

export default router;
