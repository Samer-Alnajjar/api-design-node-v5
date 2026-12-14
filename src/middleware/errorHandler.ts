import type { ErrorRequestHandler } from 'express';

// Must keep all 4 parameters, or Express treats it as normal middleware.
// Must be registered last. Never sends err.message or the stack to the client.
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
    // Express's own errors (e.g. malformed JSON from express.json()) carry a 4xx status.
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500;

    if (status === 500) console.error(err);
    if (res.headersSent) return;

    res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Bad request' });
};
