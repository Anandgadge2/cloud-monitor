import type { Request } from 'express';

// Preserve unpaged responses for existing integrations and form selectors.
export function listWindow(req: Request) {
  const page = Math.min(
    1000000,
    Math.max(1, Math.trunc(Number(req.query.page)) || 1),
  );
  const limit = Math.min(
    100,
    Math.max(1, Math.trunc(Number(req.query.limit)) || 25),
  );
  const search =
    typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 128) : '';
  const match = search
    ? {
        contains: search.replace(/[\\%_]/g, '\\$&'),
        mode: 'insensitive' as const,
      }
    : null;
  const paged = req.query.page !== undefined || req.query.limit !== undefined;
  return {
    match,
    window: {
      skip: paged ? (page - 1) * limit : undefined,
      take: paged ? limit + 1 : undefined,
    },
    result<T>(name: string, rows: T[]) {
      return paged
        ? {
            [name]: rows.slice(0, limit),
            pagination: { page, limit, hasMore: rows.length > limit },
          }
        : { [name]: rows };
    },
  };
}
