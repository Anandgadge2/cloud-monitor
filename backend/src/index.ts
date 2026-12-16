import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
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
import reportsRouter from './routes/reports';
import auditLogsRouter from './routes/auditLogs';
import usersRouter from './routes/users';

const app = express();
const PORT = Number(process.env.PORT || 5000);

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ type: 'text/csv', limit: '10mb' }));

// Mount API routers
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
    apiError(res, 'File size exceeds maximum allowed limit of 10MB', 400);
    return;
  }
  apiError(res, 'Internal server error', 500);
});

app.listen(PORT, () => {
  console.log(`MahaIT Cloud Backend listening on port ${PORT}`);
});

export default app;
