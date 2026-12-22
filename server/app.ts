import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { env } from './env.js';
import { authRouter } from './routes/authRoutes.js';
import { sessionRouter } from './routes/sessionRoutes.js';
import { questionRouter } from './routes/questionRoutes.js';
import { answerRouter } from './routes/answerRoutes.js';
import { dashboardRouter } from './routes/dashboardRoutes.js';
import { rubricRouter } from './routes/rubricRoutes.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  const allowedOrigins = new Set(
    [env.appOrigin, process.env.URL, process.env.DEPLOY_PRIME_URL, 'http://localhost:5173'].filter(
      (v): v is string => Boolean(v)
    )
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin) || origin.endsWith('.netlify.app')) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', aiProvider: env.aiProvider, timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/sessions', sessionRouter);
  app.use('/api', questionRouter);
  app.use('/api', answerRouter);
  app.use('/api', dashboardRouter);
  app.use('/api/rubrics', rubricRouter);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built SPA in production if dist/ exists
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler — never leak stack traces or secrets
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled server error:', err.message);
    if (err.message?.includes('JSON')) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}
