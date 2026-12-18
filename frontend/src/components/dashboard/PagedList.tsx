"use client";
import { useEffect, useState } from "react";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { apiFetch } from "@/lib/api";

export function usePagedList<T>(
  endpoint: string | null,
  field: string,
  query: string,
  status = "ALL",
  entity = "",
) {
  const { locale } = useAppLocale();
  const [version, setVersion] = useState(0);
  const [position, setPosition] = useState({ key: "", page: 1 });
  const [result, setResult] = useState<{
    key: string;
    items: T[];
    more: boolean;
    error?: boolean;
  }>();
  const [filters, setFilters] = useState({ query, entity });
  useEffect(() => {
    const delay = setTimeout(
      () => setFilters({ query, entity }),
      query || entity ? 200 : 0,
    );
    return () => clearTimeout(delay);
  }, [query, entity]);
  const params = new URLSearchParams({ limit: "25" });
  if (status !== "ALL") params.set("status", status);
  if (filters.query.trim())
    params.set(field === "auditLogs" ? "action" : "q", filters.query.trim());
  if (field === "auditLogs") {
    params.set("view", "list");
    if (filters.entity.trim())
      params.set("entitySearch", filters.entity.trim());
  }
  const key = endpoint + "?" + params;
  const page = position.key === key ? position.page : 1;
  const url = key + "&page=" + page;
  const request = url + "#" + version;
  const refresh = () => setVersion((n) => n + 1);
  useEffect(() => {
    if (!endpoint) return;
    let active = true;
    apiFetch(url)
      .then(async (response) => {
        if (!response.ok) throw Error();
        const { data } = await response.json();
        if (!active) return;
        const items: T[] = data[field];
        if (!items.length && page > 1) {
          setPosition({ key, page: page - 1 });
          return;
        }
        setResult({
          key: request,
          items,
          more: data.pagination.hasMore ?? page < data.pagination.totalPages,
        });
      })
      .catch(() => {
        if (active)
          setResult({ key: request, items: [], more: false, error: true });
      });
    return () => {
      active = false;
    };
  }, [endpoint, field, key, page, request, url]);
  const loading = !!endpoint && request !== result?.key;
  const mr = locale === "mr";
  const controls =
    !endpoint || loading ? null : result?.error ? (
      <button type="button" className="pill orange" onClick={refresh}>
        {mr ? "पुन्हा प्रयत्न करा" : "Unable to load. Retry"}
      </button>
    ) : (
      (page > 1 || result?.more) && (
        <div className="flex justify-end gap-3 items-center text-sm mt-4">
          <button
            type="button"
            disabled={page === 1}
            className="pill disabled:opacity-40"
            onClick={() => setPosition({ key, page: page - 1 })}
          >
            {mr ? "मागील" : "Previous"}
          </button>
          <span aria-live="polite">
            {mr ? "पृष्ठ" : "Page"} {page}
          </span>
          <button
            type="button"
            disabled={!result?.more}
            className="pill disabled:opacity-40"
            onClick={() => setPosition({ key, page: page + 1 })}
          >
            {mr ? "पुढील" : "Next"}
          </button>
        </div>
      )
    );
  return {
    items: loading ? [] : (result?.items ?? []),
    controls,
    loading,
    refresh,
    failed: !!result?.error,
    searchKey: key,
  };
}
