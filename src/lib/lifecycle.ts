// Set once on SIGTERM/SIGINT so /health/ready starts returning 503
// and the load balancer stops sending new traffic before we close.
let shuttingDown = false;

export const markShuttingDown = () => {
    shuttingDown = true;
};

export const isShuttingDown = () => shuttingDown;
