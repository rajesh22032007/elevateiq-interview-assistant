import dotenv from 'dotenv';
import path from 'node:path';
import crypto from 'node:crypto';

dotenv.config();

const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);

const defaultSecret =
  process.env.NODE_ENV === 'production' && !isServerless
    ? ''
    : 'elevateiq-fallback-secret-' + crypto.createHash('sha256').update(process.cwd()).digest('hex').slice(0, 24);

const defaultDbPath = isServerless ? '/tmp/interview_assistant.db' : './data/interview_assistant.db';

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production' || isServerless,
  isServerless,
  appOrigin: process.env.APP_ORIGIN || process.env.URL || 'http://localhost:5173',
  authSecret: process.env.AUTH_SECRET || defaultSecret,
  databasePath: path.resolve(process.cwd(), process.env.DATABASE_PATH || defaultDbPath),
  aiProvider: (process.env.AI_PROVIDER || 'sandbox').toLowerCase(),
  openAiApiKey: process.env.OPENAI_API_KEY || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
};

if (!env.authSecret || env.authSecret.length < 16) {
  throw new Error('AUTH_SECRET must be set to at least 16 characters.');
}
