import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { connectDB, getDbStatus } from './config/db.js';
import { createAuthRouter } from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import { requireAdmin } from './middleware/auth.js';
import { uploadSingleImage, uploadStoreMedia } from './middleware/upload.js';
import { uploadImage } from './controllers/uploadController.js';
import {
  createStore,
  getPublicStoreCompat,
  listStores,
} from './controllers/storeController.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import Admin from './models/Admin.js';

function parseCorsOrigins(rawValue) {
  const defaults = [
    'https://ctrl.rxassure.store',
    'https://up.rxassure.store',
    'http://localhost:5173',
    'http://localhost:5174',
  ];

  const list = String(rawValue || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return new Set(list.length > 0 ? list : defaults);
}

export function createApp() {
  const app = express();
  const allowedOrigins = parseCorsOrigins(process.env.CORS_ORIGINS);

  // Required behind Render's reverse proxy so express-rate-limit inspects client IP accurately
  app.set('trust proxy', 1);

  app.use(helmet());

  const corsOptions = {
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.trim().replace(/\/+$/, '');
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS policy: Origin ${origin} is not allowed.`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    credentials: true,
    maxAge: 86400,
  };

  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  const isTestEnv = process.env.NODE_ENV === 'test';

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTestEnv ? 10000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests. Please try again shortly.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isTestEnv ? 10000 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many login attempts. Please wait 15 minutes.' },
  });

  app.use('/api', apiLimiter);

  // Health & Render uptime monitoring
  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      db: getDbStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Core API routes
  app.use('/api/auth', createAuthRouter({ authLimiter }));
  app.use('/api/admin', adminRoutes);
  app.use('/api/public', publicRoutes);

  // Frontend compatibility routes for ctrl.rxassure.store & up.rxassure.store
  app.post('/api/uploads/image', requireAdmin, uploadSingleImage, uploadImage);
  app.get('/api/stores', requireAdmin, listStores);
  app.post('/api/stores', requireAdmin, uploadStoreMedia, createStore);
  app.get('/api/stores/:city/:storeSlug', getPublicStoreCompat);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

async function ensureInitialSuperadmin() {
  const email = String(process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.SUPERADMIN_PASSWORD || '');
  if (!email || !password) return;

  const existingCount = await Admin.countDocuments();
  if (existingCount > 0) return;

  const passwordHash = await Admin.hashPassword(password);
  await Admin.create({
    email,
    passwordHash,
    name: 'RxAssure Superadmin',
    role: 'superadmin',
  });
  console.log(`[auth] Bootstrapped initial superadmin: ${email}`);
}

async function startServer() {
  const port = Number(process.env.PORT) || 5000;

  await connectDB();
  await ensureInitialSuperadmin();

  const server = app.listen(port, () => {
    console.log(`[server] RxAssure API listening on port ${port}`);
  });

  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, closing HTTP server...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('[server] Startup failed:', err);
    process.exit(1);
  });
}

export default app;
