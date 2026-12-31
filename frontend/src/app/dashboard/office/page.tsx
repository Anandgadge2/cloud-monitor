"use client";

import { can, canVisit } from "@/lib/access";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRightLeft,
  Briefcase,
  ClipboardCheck,
  FileBarChart2,
  FolderKanban,
  Inbox,
  Network,
  UserPlus,
  Users,
} from "lucide-react";
import { useDashboardUser } from "@/components/layout/DashboardShell";
import { Retry, useResource } from "@/components/dashboard/queries";
import { KpiGridSkeleton, TableSkeleton } from "@/components/ui/Skeleton";
import { KpiCard, KpiGrid } from "@/components/ui/KpiCard";
import { SmoothTabs, SmoothTabPanel } from "@/components/ui/SmoothTabs";
import { useAppLocale } from "@/i18n/LocaleProvider";
import { OfficeMyQueueTab } from "@/components/office/OfficeMyQueueTab";
import { OfficeHierarchyTab } from "@/components/office/OfficeHierarchyTab";
import { OfficeAssignmentsTab } from "@/components/office/OfficeAssignmentsTab";
import { OfficeWorkloadTab } from "@/components/office/OfficeWorkloadTab";
import { OfficeReportsAuditTab } from "@/components/office/OfficeReportsAuditTab";
import { OfficeHandoverTab } from "@/components/office/OfficeHandoverTab";
import type { OfficeOverviewPayload } from "@/components/office/types";

type OfficeTab =
  | "queue"
  | "hierarchy"
  | "assignments"
  | "workload"
  | "reports"
  | "handover";

export default function OfficeManagementPage() {
  const { locale } = useAppLocale();
  const mr = locale === "mr";
  const { user } = useDashboardUser();
  const isDemo = user.id.startsWith("demo-");

  const canReport = can(user, "reports:read", "audit:read");
  const overviewQuery = useResource<OfficeOverviewPayload>(can(user, "office:read") ? "/api/office/overview" : null);
  const loading = overviewQuery.isPending;
  const summary = overviewQuery.data?.summary ?? null;
  const departments = useMemo(() => overviewQuery.data?.departments ?? [], [overviewQuery.data]);
  const offices = useMemo(() => overviewQuery.data?.offices ?? [], [overviewQuery.data]);
  const officers = useMemo(() => overviewQuery.data?.officers ?? [], [overviewQuery.data]);

  const [tab, setTab] = useState<OfficeTab>("queue");

  const refresh = () => {
    void overviewQuery.refetch();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-300">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#b94700]">
            <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
            {mr
              ? "वितरण ०७ ते १२ · कार्यालय व वितरण कार्यप्रणाली"
              : "Deliverables 07–12 · Office Management & Delivery Workflow"}
          </div>
          <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[#140b07] leading-tight">
            {mr ? "कार्यालय, कार्यभार व वितरण केंद्र" : "Office, Workload & Delivery Hub"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            {mr
              ? "विभाग-कार्यालय रचना, अधिकारी पदस्थापना इतिहास, प्रकल्प नियुक्त्या, वैयक्तिक कार्य रांग, कार्यभार पुनर्वाटप, अहवाल व हस्तांतरण."
              : "Manage office hierarchy, officer posting history, project assignments, personal work queues, >100% workload alerts, reassignment, audit reports, and handover readiness."}
          </p>
        </div>

        {canVisit(user, "/dashboard/users") && (
          <Link
            href="/dashboard/users"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[2px] bg-[#140b07] hover:bg-[#b94700] text-white text-xs font-semibold transition-colors shrink-0 self-start sm:self-end"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {mr ? "अधिकारी व्यवस्थापित करा" : "Manage Users"}
          </Link>
        )}
      </header>

      {/* Executive KPI Strip */}
      {summary && (
        <KpiGrid label={mr ? "कार्यालय निर्देशांक" : "Office workflow metrics"}>
          <KpiCard
            label={mr ? "अधिकारी व कार्यालये" : "Officers & Offices"}
            value={summary.totalOfficers}
            sub={`${summary.activeOfficers} active · ${summary.totalOffices ?? offices.length} offices`}
            dot="bg-[#140b07]"
            icon={Users}
            onClick={() => setTab("hierarchy")}
            active={tab === "hierarchy"}
          />
          <KpiCard
            label={mr ? "सक्रिय प्रकल्प" : "Active Projects"}
            value={summary.activeProjects}
            sub={`of ${summary.totalProjects} total`}
            dot="bg-indigo-600"
            icon={FolderKanban}
            onClick={() => setTab("assignments")}
            active={tab === "assignments"}
          />
          <KpiCard
            label={mr ? "प्रलंबित / मुदत उलटलेली कामे" : "Open & Overdue Tasks"}
            value={summary.openTasks ?? summary.totalPendingActions}
            sub={`${summary.overdueTasks ?? 0} overdue`}
            dot="bg-amber-500"
            icon={Inbox}
            onClick={() => setTab("queue")}
            active={tab === "queue"}
          />
          <KpiCard
            label={mr ? "१००% पेक्षा जास्त कार्यभार" : "Allocation > 100%"}
            value={summary.overAllocatedOfficers ?? summary.overloadedOfficers}
            sub={`${summary.overloadedOfficers} overloaded · ${summary.heavyOfficers} heavy`}
            dot="bg-rose-600"
            icon={AlertTriangle}
            onClick={() => setTab("workload")}
            active={tab === "workload"}
          />
        </KpiGrid>
      )}

      {/* Navigation Tabs */}
      <SmoothTabs<OfficeTab>
        layoutId="officeModuleTabs"
        variant="tray"
        activeKey={tab}
        onChange={setTab}
        tabs={[
          { key: "queue", label: mr ? "माझी कार्य रांग" : "My Queue (D09)", icon: Inbox },
          { key: "hierarchy", label: mr ? "कार्यालय रचना" : "Hierarchy & Directory (D07)", icon: Network },
          { key: "assignments", label: mr ? "प्रकल्प नियुक्त्या" : "Assignments (D08)", icon: FolderKanban },
          { key: "workload", label: mr ? "कार्यभार व पुनर्वाटप" : "Workload & Reassign (D10)", icon: ArrowRightLeft },
          ...(canReport ? [{ key: "reports" as const, label: mr ? "अहवाल व लेखापरीक्षण" : "Reports & Audit (D11)", icon: FileBarChart2 }] : []),
          ...(can(user, "office:configure") ? [{ key: "handover" as const, label: mr ? "हस्तांतरण (D12)" : "Handover (D12)", icon: ClipboardCheck }] : []),
        ]}
      />

      {loading ? (
        <div className="space-y-4">
          <KpiGridSkeleton count={4} contained={true} />
          <TableSkeleton rows={5} cols={6} showToolbar={true} />
        </div>
      ) : overviewQuery.isError ? (
        <Retry retry={() => void overviewQuery.refetch()} />
      ) : (
        <SmoothTabPanel panelKey={tab}>
          {tab === "queue" && (
            <OfficeMyQueueTab
              user={user}
              officers={officers}
              mr={mr}
              onMutated={refresh}
            />
          )}
          {tab === "hierarchy" && (
            <OfficeHierarchyTab
              user={user}
              departments={departments}
              offices={offices}
              officers={officers}
              mr={mr}
              onMutated={refresh}
            />
          )}
          {tab === "assignments" && (
            <OfficeAssignmentsTab
              user={user}
              officers={officers}
              mr={mr}
              onMutated={refresh}
            />
          )}
          {tab === "workload" && (
            <OfficeWorkloadTab
              user={user}
              offices={offices}
              officers={officers}
              mr={mr}
              onMutated={refresh}
            />
          )}
          {canReport && tab === "reports" && (
            <OfficeReportsAuditTab
              user={user}
              officers={officers}
              mr={mr}
              isDemo={isDemo}
            />
          )}
          {can(user, "office:configure") && tab === "handover" && (
            <OfficeHandoverTab user={user} />
          )}
        </SmoothTabPanel>
      )}
    </div>
  );
}
