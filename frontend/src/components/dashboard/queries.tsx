"use client";

import {
  QueryClient,
  QueryClientProvider,
  queryOptions,
  useQuery,
} from "@tanstack/react-query";
import { useState, useEffect, type ReactNode } from "react";
import { apiFetch, subscribeToWrites } from "@/lib/api";
import type { AuthUser } from "@/types/portal";
import { useAppLocale } from "@/i18n/LocaleProvider";

export const summaryPath = "/api/dashboard/summary";
export const pageSize = 25;
export function portalQuery<T>(url: string) {
  return queryOptions({
    queryKey: ["portal", url] as const,
    queryFn: async ({ signal }): Promise<T> => {
      const res = await apiFetch(url, { signal, cache: "no-store" });
      if (res.status === 401 && typeof window !== "undefined")
        window.location.replace("/login");
      if (!res.ok) throw new Error("Could not load " + url.split("?")[0]);
      const json = await res.json();
      if (!json.success || !json.data) throw new Error("Missing response data");
      return json.data;
    },
    staleTime: 30000,
    gcTime: 300000,
    retry: false,
  });
}

export function useResource<T>(url: string | null) {
  return useQuery({ ...portalQuery<T>(url ?? ""), enabled: !!url });
}
export function useOptions<T>(url: string | null, field: string) {
  const result = useResource<Record<string, T[]>>(url);
  return {
    ...result,
    items: result.data?.[field] ?? [],
    loading: !!url && result.isPending,
  };
}
export function RowsPlaceholder({ rows = 3 }: { rows?: number }) {
  const { locale } = useAppLocale();
  return (
    <div
      role="status"
      aria-label={locale === "mr" ? "लोड होत आहे" : "Loading"}
      className="space-y-3 py-3 motion-safe:animate-pulse"
    >
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="rounded-xl border border-slate-100 bg-white flex items-center gap-6 p-4"
        >
          <span className="rounded bg-slate-100 h-4 w-1/4" />
          <span className="rounded bg-slate-100 h-3 w-1/3" />
          <span className="rounded-full bg-slate-100 h-5 w-20 ml-auto" />
        </div>
      ))}
    </div>
  );
}
export function Retry({ retry }: { retry: () => void }) {
  const { locale } = useAppLocale();
  return (
    <button type="button" className="pill orange my-3" onClick={retry}>
      {locale === "mr" ? "पुन्हा प्रयत्न करा" : "Unable to load. Retry"}
    </button>
  );
}
function initialReads(path: string, role: AuthUser["role"]) {
  const list = (resource: string) =>
    "/api/" +
    resource +
    "?limit=" +
    pageSize +
    (["work-orders", "requisitions", "invoices"].includes(resource)
      ? "&view=list"
      : "") +
    "&page=1";
  switch (path) {
    case "/dashboard":
      return [summaryPath];
    case "/dashboard/onboarding":
      return role === "CSP_PROVIDER"
        ? [list("providers")]
        : [list("departments"), list("projects")];
    case "/dashboard/requisitions":
      return role === "DEPT_NODAL_OFFICER" || role === "MAHAIT_ADMIN"
        ? [
            "/api/projects?view=options",
            "/api/providers?view=options",
            list("requisitions"),
          ]
        : [list("requisitions")];
    case "/dashboard/payments":
      return role === "CSP_PROVIDER" || role === "MAHAIT_ADMIN"
        ? ["/api/work-orders?view=options"]
        : [list("invoices")];
    case "/dashboard/operations":
      return [list("usage")];
    case "/dashboard/analytics":
      return ["/api/analytics"];
    case "/dashboard/audit":
      return [
        list("reports/pending-payments"),
        "/api/reports/pending-payments?view=buckets",
      ];
    default:
      return [];
  }
}

// The client lives only for this authenticated dashboard. No protected records
// are persisted to disk or shared across users, tenants or role changes.
export function SessionQueries({
  user,
  paths,
  children,
}: {
  user: AuthUser;
  paths: string[];
  children: ReactNode;
}) {
  const [client] = useState(() => new QueryClient());
  const routes = paths.join(",");
  useEffect(() => {
    let stopped = false;
    const allowed = routes.split(",");
    const warm = (url: string) => client.prefetchQuery(portalQuery(url));
    const intent = (event: Event) => {
      const link =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || !allowed.includes(link.pathname)) return;
      const status = new URL(link.href).searchParams.get("status");
      if (
        status &&
        ["/dashboard/requisitions", "/dashboard/payments"].includes(
          link.pathname,
        )
      ) {
        const field = link.pathname.endsWith("payments")
          ? "invoices"
          : "requisitions";
        void warm(
          "/api/" +
            field +
            "?limit=" +
            pageSize +
            "&status=" +
            encodeURIComponent(status) +
            "&view=list&page=1",
        );
      } else initialReads(link.pathname, user.role).forEach(warm);
    };
    document.addEventListener("pointerover", intent);
    document.addEventListener("focusin", intent);
    const unsubscribe = subscribeToWrites((path) => {
      if (path.startsWith("/api/auth/")) {
        client.clear();
        return;
      }
      const resource = path.split("/")[2];
      if (resource === "upload") return;
      const affected = new Set([resource, "audit-logs", "dashboard"]);
      if (resource === "requisitions") {
        affected.add("work-orders");
        affected.add("projects");
      }
      if (resource === "invoices" || resource === "usage") {
        for (const name of ["analytics", "invoices", "usage", "reports"])
          affected.add(name);
      }
      if (resource === "requisitions") affected.add("analytics");
      const predicate = (q: { queryKey: readonly unknown[] }) =>
        affected.has(String(q.queryKey[1]).split(/[/?]/)[2]);
      void client.cancelQueries({ predicate }).then(() => {
        if (!stopped) void client.invalidateQueries({ predicate });
      });
    });
    // Limit background concurrency so the current page keeps priority.
    const queue = allowed
      .filter((p) => p !== location.pathname)
      .flatMap((p) => initialReads(p, user.role));
    const worker = async () => {
      while (!stopped && queue.length) await warm(queue.shift()!);
    };
    const timer = window.setTimeout(() => {
      void worker();
      void worker();
    }, 150);
    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("pointerover", intent);
      document.removeEventListener("focusin", intent);
      client.clear();
    };
  }, [routes, client, user.role]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
