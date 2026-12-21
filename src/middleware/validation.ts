import type { RequestHandler } from 'express';
import type { z } from 'zod';

type Source = 'body' | 'params' | 'query';

// Error labels the API already returns; kept stable for clients and tests.
const ERROR_LABEL: Record<Source, string> = {
    body: 'Validation failed',
    params: 'Invalid params',
    query: 'Invalid query',
};

// One factory for all three sources. safeParse never throws, so a bad request
// is always a 400 here and never reaches the error handler.
export const validate = (source: Source, schema: z.ZodType): RequestHandler => (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
        return void res.status(400).json({
            error: ERROR_LABEL[source],
            details: result.error.issues.map((issue) => ({
                // String() first: a path segment can be a symbol, and join() throws on symbols.
                field: issue.path.map(String).join('.'),
                message: issue.message,
            })),
        });
    }

    // req.body may be replaced. req.query is read-only in Express 5, and req.params is
    // reset per router, so parsed (coerced/defaulted) values live in res.locals instead.
    if (source === 'body') req.body = result.data;
    else res.locals[source] = result.data;
    next();
};
