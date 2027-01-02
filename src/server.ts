import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import healthRoutes from './routes/healthRoutes.ts';
import authRoutes from './routes/authRoutes.ts';
import userRoutes from './routes/userRoutes.ts';
import habitRoutes from './routes/habitRoutes.ts';
import { notFound } from './middleware/notFound.ts';
import { requireJson } from './middleware/requireJson.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { env, isTest } from '../env.ts';

const app = express();

// helmet() and cors() are factories: calling them returns the middleware function.
// Route handlers are already middleware functions, so they are passed without ().
app.use(helmet()); // sets security-related HTTP headers

// Health checks come right AFTER helmet (they used to be first).
// WHY: every response, including health, should carry the security headers; helmet
// costs almost nothing. They still come BEFORE cors, body parsing and morgan, so
// probes stay cheap and don't flood the logs. They must also stay before any
// authentication: a load balancer has no token.
app.use('/health', healthRoutes); // GET /health/live, GET /health/ready

// CORS: only origins listed in ALLOWED_ORIGINS may call the API from a browser.
// If the list is empty, none may. WHY no "allow all in dev" any more: together with
// credentials, every website you visit could read this API's answers as the signed-in user.
// WHY credentials: without it the browser ignores the refresh cookie when the client runs
// on another origin (e.g. localhost:5173).
app.use(cors({ origin: env.ALLOWED_ORIGINS, credentials: true }));

app.use(express.json()); // parses JSON request bodies into req.body
// express.urlencoded() was removed on purpose.
// WHY: this is a JSON-only API, and requireJson (below) already returns 415 for form
// bodies on /api, so the form parser only did work that was then rejected.
// Add it back only if you add a route that accepts HTML form posts.
app.use(morgan('dev', { skip: () => isTest })); // logs requests (off in tests)

app.use('/api', requireJson); // 415 for POST/PUT/PATCH bodies that aren't JSON
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/habits', habitRoutes);

app.use(notFound); // JSON 404 for any unknown path, after all routers
app.use(errorHandler); // ALWAYS last

export default app;
