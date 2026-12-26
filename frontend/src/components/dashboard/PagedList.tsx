"use client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { pageSize, portalQuery, Retry } from "./queries";

interface Page<T> {
  items: T[];
  more: boolean;
}
interface PageResponse {
  pagination?: { hasMore?: boolean; totalPages?: number };
  [key: string]: unknown;
}

export function usePagedList<T>(
  endpoint: string | null,
  field: string,
  query = "",
  status = "ALL",
  entity = "",
) {
  const { locale } = useAppLocale();
  const client = useQueryClient();
  const [position, setPosition] = useState({ key: "", page: 1 });
  const [filters, setFilters] = useState({ query, entity });
  useEffect(() => {
    if (filters.query === query && filters.entity === entity) return;
    const id = setTimeout(
      () => setFilters({ query, entity }),
      query || entity ? 180 : 0,
    );
    return () => clearTimeout(id);
  }, [query, entity, filters]);
  const params = new URLSearchParams({ limit: String(pageSize) });
  if (status !== "ALL")
    params.set(field === "pendingInvoices" ? "bucket" : "status", status);
  if (filters.query.trim())
    params.set(field === "auditLogs" ? "action" : "q", filters.query.trim());
  if (field === "auditLogs") {
    params.set("view", "list");
    if (filters.entity.trim())
      params.set("entitySearch", filters.entity.trim());
  }
  if (["workOrders", "requisitions", "invoices"].includes(field))
    params.set("view", "list");
  const key = endpoint + "?" + params;
  const page = position.key === key ? position.page : 1;
  const prefix = key + "&page=";
  const result = useQuery({
    ...portalQuery<PageResponse>(prefix + page),
    enabled: !!endpoint,
    placeholderData: (previous, last) =>
      String(last?.queryKey[1]).startsWith(prefix) ? previous : undefined,
    select: (data): Page<T> => {
      const items = data[field] as T[];
      if (!Array.isArray(items)) throw new Error("Missing list");
      // Unpaged integrations still return the complete list.
      if (!data.pagination)
        return {
          items: items.slice((page - 1) * pageSize, page * pageSize),
          more: items.length > page * pageSize,
        };
      return {
        items,
        more:
          data.pagination.hasMore ?? page < (data.pagination.totalPages ?? 1),
      };
    },
  });
  const more = result.data?.more;
  const empty = result.data?.items.length === 0;
  const moving = result.isPlaceholderData;
  useEffect(() => {
    if (!endpoint || moving) return;
    if (empty && page > 1) {
      setPosition({ key, page: page - 1 });
      return;
    }
    if (more) void client.prefetchQuery(portalQuery(prefix + (page + 1)));
  }, [client, endpoint, key, page, prefix, moving, more, empty]);
  const mr = locale === "mr";
  const controls = !endpoint ? null : result.isError ? (
    <Retry retry={result.refetch} />
  ) : (
    (page > 1 || more) && (
      <div className="flex justify-end gap-3 items-center text-sm mt-4">
        <button
          type="button"
          disabled={moving || page === 1}
          className="pill disabled:opacity-40"
          onClick={() => setPosition({ key, page: page - 1 })}
        >
          {mr ? "मागील" : "Previous"}
        </button>
        <span aria-live="polite">
          {mr ? "पृष्ठ" : "Page"} {page}
          {moving ? " …" : ""}
        </span>
        <button
          type="button"
          disabled={moving || !more}
          className="pill disabled:opacity-40"
          onClick={() => setPosition({ key, page: page + 1 })}
        >
          {mr ? "पुढील" : "Next"}
        </button>
      </div>
    )
  );
  return {
    items: result.data?.items ?? [],
    loading: !!endpoint && result.isPending,
    controls,
    failed: result.isError,
    refresh: result.refetch,
    page,
  };
}

export function useClientPagination<T>(
  items: T[],
  resetKey: string,
  size = pageSize,
) {
  const { locale } = useAppLocale();
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const rawPage = state.key === resetKey ? state.page : 1;
  const page = Math.min(rawPage, totalPages);
  const start = (page - 1) * size;
  const pagedItems = items.slice(start, start + size);
  const mr = locale === "mr";

  const controls =
    items.length > size ? (
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm mt-4 pt-3 border-t border-slate-100">
        <span className="text-xs text-slate-500">
          {mr
            ? `${start + 1}–${Math.min(start + size, items.length)} / ${items.length}`
            : `Showing ${start + 1}–${Math.min(start + size, items.length)} of ${items.length}`}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            className="pill disabled:opacity-40 cursor-pointer"
            onClick={() => setState({ key: resetKey, page: page - 1 })}
          >
            {mr ? "मागील" : "Previous"}
          </button>
          <span className="text-xs font-medium text-slate-700 px-1" aria-live="polite">
            {mr ? "पृष्ठ" : "Page"} {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            className="pill disabled:opacity-40 cursor-pointer"
            onClick={() => setState({ key: resetKey, page: page + 1 })}
          >
            {mr ? "पुढील" : "Next"}
          </button>
        </div>
      </div>
    ) : null;

  return { items: pagedItems, page, totalPages, controls };
}
