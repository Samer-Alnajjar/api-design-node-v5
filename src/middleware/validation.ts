import type { RequestHandler } from 'express';
import type { z } from 'zod';

const formatIssues = (error: z.ZodError) =>
    error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));

export const validateBody = (schema: z.ZodType): RequestHandler => (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
        res.status(400).json({ error: 'Validation failed', details: formatIssues(result.error) });
        return;
    }
    req.body = result.data;
    next();
};

export const validateParams = (schema: z.ZodType): RequestHandler => (req, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
        res.status(400).json({ error: 'Invalid params', details: formatIssues(result.error) });
        return;
    }
    next();
};

// req.query is read-only in Express 5, so this only validates and never writes back.
export const validateQuery = (schema: z.ZodType): RequestHandler => (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
        res.status(400).json({ error: 'Invalid query', details: formatIssues(result.error) });
        return;
    }
    next();
};
