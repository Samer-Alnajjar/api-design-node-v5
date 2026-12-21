import type { RequestHandler } from 'express';

// express.json() silently skips non-JSON bodies, leaving req.body undefined, which
// would surface as a confusing "Validation failed" with field "". Reject them up front.
export const requireJson: RequestHandler = (req, res, next) => {
    // Same "has a body" rule body-parser uses: chunked, or a non-zero Content-Length.
    const sendsBody = req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length'] ?? 0) > 0;
    const hasBody = ['POST', 'PUT', 'PATCH'].includes(req.method) && sendsBody;
    if (hasBody && !req.is('application/json')) {
        return void res.status(415).json({ error: 'Content-Type must be application/json' });
    }
    next();
};
