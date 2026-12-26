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
    staleTime: 60000,
    gcTime: 600000,
    refetchOnWindowFocus: false,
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
        ? ["/api/providers"]
        : ["/api/departments", "/api/projects", "/api/providers"];
    case "/dashboard/onboarding/departments":
      return role === "CSP_PROVIDER" ? [] : ["/api/departments"];
    case "/dashboard/onboarding/projects":
      return role === "CSP_PROVIDER"
        ? []
        : ["/api/projects", "/api/departments"];
    case "/dashboard/onboarding/csps":
      return ["/api/providers?page=1&limit=100"];
    case "/dashboard/onboarding/rate-cards":
      return ["/api/providers"];
    case "/dashboard/onboarding/verification":
      return role === "DEPT_APPROVING_AUTH"
        ? ["/api/projects"]
        : [
            "/api/departments",
            "/api/projects",
            "/api/providers?page=1&limit=100",
          ];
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
    case "/dashboard/office":
      return role === "CSP_PROVIDER" ? [] : ["/api/office/overview"];
    case "/dashboard/users":
      return role === "MAHAIT_ADMIN" ? [list("users")] : [];
    case "/dashboard/rbac":
      return role === "MAHAIT_ADMIN"
        ? [
            "/api/rbac/permissions",
            "/api/rbac/roles",
            "/api/invites",
            "/api/departments",
            "/api/providers",
            "/api/users",
          ]
        : [
            "/api/rbac/permissions",
            "/api/rbac/roles",
            "/api/invites",
            "/api/departments",
          ];
    default:
      return [];
  }
}

const ONBOARDING_SUB_PATHS = [
  "/dashboard/onboarding/departments",
  "/dashboard/onboarding/projects",
  "/dashboard/onboarding/csps",
  "/dashboard/onboarding/rate-cards",
  "/dashboard/onboarding/verification",
];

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
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60000,
            gcTime: 600000,
            refetchOnWindowFocus: false,
            refetchOnReconnect: true,
            retry: false,
          },
        },
      }),
  );
  const routes = paths.join(",");
  useEffect(() => {
    let stopped = false;
    const allowed = routes.split(",");
    const isAllowedPath = (pathname: string) =>
      allowed.includes(pathname) ||
      (allowed.includes("/dashboard/onboarding") &&
        ONBOARDING_SUB_PATHS.includes(pathname));
    const warm = (url: string) => {
      if (stopped) return Promise.resolve();
      return client.prefetchQuery(portalQuery(url));
    };
    const intent = (event: Event) => {
      const link =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || !link.href) return;
      let target: URL;
      try {
        target = new URL(link.href, location.origin);
      } catch {
        return;
      }
      if (target.origin !== location.origin || !isAllowedPath(target.pathname))
        return;
      const status = target.searchParams.get("status");
      if (
        status &&
        ["/dashboard/requisitions", "/dashboard/payments"].includes(
          target.pathname,
        )
      ) {
        const field = target.pathname.endsWith("payments")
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
      } else initialReads(target.pathname, user.role).forEach(warm);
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
        affected.add("office");
        affected.add("analytics");
      }
      if (resource === "invoices" || resource === "usage") {
        for (const name of ["analytics", "invoices", "usage", "reports", "office"])
          affected.add(name);
      }
      if (
        resource === "departments" ||
        resource === "projects" ||
        resource === "providers"
      ) {
        affected.add("office");
      }
      if (resource === "users" || resource === "invites" || resource === "rbac") {
        affected.add("users");
        affected.add("invites");
        affected.add("rbac");
        affected.add("office");
      }
      const predicate = (q: { queryKey: readonly unknown[] }) =>
        affected.has(String(q.queryKey[1]).split(/[/?]/)[2]);
      void client.cancelQueries({ predicate }).then(() => {
        if (!stopped) void client.invalidateQueries({ predicate });
      });
    });
    // Limit background concurrency so the current page keeps priority.
    const seen = new Set<string>();
    const queue = allowed
      .filter((p) => p !== location.pathname)
      .flatMap((p) => initialReads(p, user.role))
      .filter((url) => {
        if (seen.has(url)) return false;
        seen.add(url);
        return true;
      });
    const worker = async () => {
      while (!stopped && queue.length) await warm(queue.shift()!);
    };
    const timer = window.setTimeout(() => {
      void worker();
      void worker();
      void worker();
    }, 120);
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
