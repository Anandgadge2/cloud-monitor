import 'dotenv/config';
import operationsRouter from './routes/operations';
import express, { NextFunction, Request, Response } from 'express';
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
import dashboardRouter from './routes/dashboard';
import reportsRouter from './routes/reports';
import auditLogsRouter from './routes/auditLogs';
import usersRouter from './routes/users';
import officeRouter from './routes/office';
import rbacRouter from './routes/rbac';
import invitesRouter from './routes/invites';

const app = express();
const PORT = Number(process.env.PORT || 5000);

function normalizeOrigin(raw: string): string {
  return raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\/+$/, '');
}

const envOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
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
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  optionsSuccessStatus: 204,
};

app.set('trust proxy', 1);
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && !allowedOrigins.has(normalizeOrigin(origin))) {
    apiError(res, 'Origin not permitted', 403);
    return;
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
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ type: 'text/csv', limit: '10mb' }));

app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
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
app.use('/api/reports', reportsRouter);
app.use('/api/audit-logs', auditLogsRouter);
app.use('/api/users', usersRouter);
app.use('/api/office', officeRouter);
app.use('/api/rbac', rbacRouter);
app.use('/api/invites', invitesRouter);

// 404 handler for unknown API routes
app.use((_req: Request, res: Response) => {
  apiError(res, 'API endpoint not found', 404);
});

// Global error handler — never expose internal stack traces
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'LIMIT_FILE_SIZE'
  ) {
    apiError(res, 'File size exceeds maximum allowed limit of 4MB', 400);
    return;
  }
  apiError(res, 'Internal server error', 500);
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`MahaIT Cloud Backend listening on port ${PORT}`);
  });
}

export default app;
