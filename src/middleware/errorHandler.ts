import { STATUS_CODES } from 'node:http';
import type { ErrorRequestHandler } from 'express';

// Must keep all 4 parameters, or Express treats it as normal middleware.
// Must be registered last. Never sends err.message or the stack to the client.
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
    // Headers already went out (e.g. an error mid-stream): too late for JSON.
    // Hand it to Express's final handler, which closes the connection.
    if (res.headersSent) return next(err);

    // Express/body-parser errors carry a 4xx status (400 bad JSON, 413 too large, 415 ...).
    const raw = err?.status ?? err?.statusCode;
    const status = typeof raw === 'number' && raw >= 400 && raw < 600 ? raw : 500;

    if (status >= 500) console.error(err);

    // Standard reason phrase only: parser messages can echo the client's input back.
    res.status(status).json({ error: STATUS_CODES[status] ?? 'Error' });
};
