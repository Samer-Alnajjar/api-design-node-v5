import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { z } from 'zod';

export const validateBody = (schema: z.ZodSchema) => {
    return (req: Request, res: Response, next: NextFunction) => {
        try {
            const validatedBody = schema.parse(req.body);
            req.body = validatedBody;
            next();
        } catch (error) {
            if (error instanceof ZodError) {
                res.status(400).json({ errors: 'Validation failed', details: error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) });
            }
            next(error)
        }
    }
}

export const validateParams = (schema: z.ZodSchema) => {
    return (req: Request, res: Response, next: NextFunction) => {
        try {
            schema.parse(req.params);
            next();
        } catch (error) {
            if (error instanceof ZodError) {
                res.status(400).json({ errors: 'Invalid params', details: error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) });
            }
            next(error)
        }
    }
}

export const validateQuery = (schema: z.ZodSchema) => {
    return (req: Request, res: Response, next: NextFunction) => {
        try {
            schema.parse(req.query);
            next();
        } catch (error) {
            if (error instanceof ZodError) {
                res.status(400).json({ errors: 'Invalid query', details: error.issues.map(issue => ({ field: issue.path.join('.'), message: issue.message })) });
            }
            next(error)
        }
    }
}
