import { Router } from 'express';
import { validateBody, validateParams } from '../middleware/validation.ts';
import { z } from 'zod';

const router = Router();

const createHabitSchema = z.object({
    name: z.string().min(1),
});

const completeParamsSchema = z.object({
    id: z.string().max(2)
})

router.get('/', (req, res) => {
    res.status(200).json({
        message: 'Habits fetched successfully',
    });
});

router.get('/:id', (req, res) => {
    res.status(200).json({
        message: `Habit ${req.params.id} fetched successfully`,
    });
});

router.post('/', validateBody(createHabitSchema), (req, res) => {
    res.status(201).json({
        message: 'Habit created successfully',
    });
});

router.delete('/:id', (req, res) => {
    res.status(204).json({
        message: `Habit ${req.params.id} deleted successfully`,
    });
});

router.post('/:id/complete', validateParams(completeParamsSchema), validateBody(createHabitSchema), (req, res) => {
    res.status(200).json({
        message: `Habit ${req.params.id} completed successfully`,
    });
});

export default router;
