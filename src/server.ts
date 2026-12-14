import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import healthRoutes from './routes/healthRoutes.ts';
import authRoutes from './routes/authRoutes.ts';
import userRoutes from './routes/userRoutes.ts';
import habitRoutes from './routes/habitRoutes.ts';
import { notFound } from './middleware/notFound.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { env, isDev, isTest } from '../env.ts';

const app = express();

// Health checks go first: cheap, public, no body parsing, no logging noise from probes.
app.use('/health', healthRoutes); // GET /health/live, GET /health/ready

// helmet() and cors() are factories: calling them returns the middleware function.
// Route handlers are already middleware functions, so they are passed without ().
app.use(helmet()); // sets security-related HTTP headers
// CORS: only origins listed in ALLOWED_ORIGINS may call the API from a browser.
// If the list is empty, allow every origin in dev only; otherwise allow none.
app.use(cors({
    origin: env.ALLOWED_ORIGINS.length > 0 ? env.ALLOWED_ORIGINS : isDev,
}));

app.use(express.json()); // parses JSON request bodies into req.body
app.use(express.urlencoded({ extended: true })); // parses HTML form bodies into req.body
app.use(morgan('dev', { skip: () => isTest })); // logs requests (off in tests)

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/habits', habitRoutes);

app.use('/api', notFound); // JSON 404 for unknown API paths, after all API routers
app.use(errorHandler); // ALWAYS last

export default app;
