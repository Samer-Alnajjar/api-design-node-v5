import { Router } from 'express';
import { checkDatabase } from '../db/connection.ts';
import { isShuttingDown } from '../lib/lifecycle.ts';
import { withTimeout } from '../lib/withTimeout.ts';

const router = Router();

// Liveness: "is the process alive?" Checks nothing outside the process,
// so a database outage never makes the platform restart every instance.
router.get('/live', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

// Readiness: "can this instance serve traffic right now?"
// Checks required dependencies only, with a 1-second limit. Never sends error details.
router.get('/ready', async (req, res) => {
    if (isShuttingDown()) {
        res.status(503).json({ status: 'shutting down' });
        return;
    }
    try {
        await withTimeout(checkDatabase(), 1000);
        res.status(200).json({ status: 'ready' });
    } catch {
        res.status(503).json({ status: 'not ready' });
    }
});

export default router;
