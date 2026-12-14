import app from './server.ts';
import { pool } from './db/connection.ts';
import { markShuttingDown } from './lib/lifecycle.ts';

import { env, isProd } from '../env.ts';

const server = app.listen(env.PORT, (error?: Error) => {
    if (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
    console.log(`Server is running on port: ${env.PORT}`);
    console.log(`Environment: ${env.NODE_ENV}`);
});

// In production, give the load balancer time to see /health/ready = 503 and stop
// sending traffic. In dev, `node --watch` restarts on every save, so don't wait.
const DRAIN_MS = isProd ? 10_000 : 0;

let stopping = false;
const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`${signal} received, shutting down...`);

    markShuttingDown(); // 1. /health/ready starts returning 503

    setTimeout(() => {
        // 2. stop accepting connections and let in-flight requests finish
        server.close(async () => {
            await pool.end(); // 3. close database connections
            process.exit(0);
        });
    }, DRAIN_MS);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
