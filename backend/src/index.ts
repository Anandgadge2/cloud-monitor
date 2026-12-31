import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import operationsRouter from './routes/operations';
import express, { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import cors, { CorsOptions } from 'cors';
import cookieParser from 'cookie-parser';
import { apiError } from './lib/rbac';
import healthRouter from './routes/health';
import authRouter from './routes/auth';
import uploadRouter from './routes/upload';
import departmentsRouter from './routes/departments';
import projectsRouter from './routes/projects';
import providersRouter from './routes/providers';
import requisitionsRouter from './routes/requisitions';
import workOrdersRouter from './routes/workOrders';
import invoicesRouter from './routes/invoices';
import paymentsRouter from './routes/payments';
import dashboardRouter from './routes/dashboard';
import reportsRouter from './routes/reports';
import auditLogsRouter from './routes/auditLogs';
import usersRouter from './routes/users';
import mappingsRouter from './routes/mappings';
import officeRouter from './routes/office';
import rbacRouter from './routes/rbac';
import invitesRouter from './routes/invites';
import notificationsRouter from './routes/notifications';

const app = express();
const PORT = Number(process.env.PORT || 5000);

function normalizeOrigin(raw: string): string {
  return raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\/+$/, '');
}

const envOrigins = [process.env.FRONTEND_URL || '', process.env.CORS_ORIGIN || '']
  .flatMap((value) => value.split(','))
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = new Set<string>([
  ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3000']),
  ...(process.env.PORTAL_EXPLICIT_ORIGINS === 'true'
    ? []
    : ['https://cloud-monitor-frontend.vercel.app']),
  ...envOrigins,
]);

const corsOptions: CorsOptions = {
  origin(requestOrigin, callback) {
    if (!requestOrigin) {
      callback(null, true);
      return;
    }

    const normalized = normalizeOrigin(requestOrigin);
    if (allowedOrigins.has(normalized)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin ${normalized} not allowed by CORS`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id'],
  optionsSuccessStatus: 204,
};

function safeExtractOrigin(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/health',
  message: {
    success: false,
    error: 'Too many requests. Please slow down and try again.',
  },
});

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  const incomingId = req.get('x-request-id');
  const requestId =
    incomingId && /^[A-Za-z0-9._-]{8,64}$/.test(incomingId)
      ? incomingId
      : randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  if (process.env.NODE_ENV !== 'production') {
    const start = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - start;
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
    });
  }
  next();
});
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && !allowedOrigins.has(normalizeOrigin(origin))) {
    apiError(res, 'Origin not permitted', 403);
    return;
  }
  if (
    !origin &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())
  ) {
    const referer = req.get('referer');
    if (referer) {
      const refOrigin = safeExtractOrigin(referer);
      if (!refOrigin || !allowedOrigins.has(normalizeOrigin(refOrigin))) {
        apiError(res, 'Referer origin not permitted', 403);
        return;
      }
    }
  }
  next();
});
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cookieParser());
app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      const url = (req as Request).originalUrl || '';
      if (url.startsWith('/api/payments/gateway/') && url.includes('/webhook')) {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  })
);
app.use(express.text({ type: 'text/csv', limit: '5mb' }));

app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
app.use('/api', apiLimiter);
app.use('/api', operationsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/departments', departmentsRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/providers', providersRouter);
app.use('/api/requisitions', requisitionsRouter);
app.use('/api/work-orders', workOrdersRouter);
app.use('/api/invoices', invoicesRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/audit-logs', auditLogsRouter);
app.use('/api/users', usersRouter);
app.use('/api/mappings', mappingsRouter);
app.use('/api/office', officeRouter);
app.use('/api/rbac', rbacRouter);
app.use('/api/invites', invitesRouter);
app.use('/api/notifications', notificationsRouter);

// 404 handler for unknown API routes
app.use((_req: Request, res: Response) => {
  apiError(res, 'API endpoint not found', 404);
});

// Global error handler — never expose internal stack traces
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'LIMIT_FILE_SIZE'
  ) {
    apiError(res, 'File size exceeds maximum allowed limit of 5MB', 400);
    return;
  }
  const requestId =
    typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
  console.error(
    JSON.stringify({
      level: 'error',
      event: 'unhandled_error',
      requestId,
      method: req.method,
      path: req.path,
      error: err instanceof Error ? err.name : 'UnknownError',
      message: err instanceof Error ? err.message : 'Unexpected failure',
      timestamp: new Date().toISOString(),
    })
  );
  apiError(res, 'Internal server error', 500);
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(
      JSON.stringify({
        level: 'info',
        event: 'server_started',
        port: PORT,
        env: process.env.NODE_ENV || 'development',
        timestamp: new Date().toISOString(),
      })
    );
  });
}

export default app;
