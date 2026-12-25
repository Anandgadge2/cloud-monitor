# MahaIT Cloud Monitor — Architecture & Workflow

This document summarizes the actual architecture, user roles, onboarding data, and end-to-end operational/payment workflows implemented in the **MahaIT Cloud Monitor** portal.

---

## 1. High-Level Architecture

```mermaid
flowchart LR
    U[Browser / Mobile UI] --> FE["Frontend (Next.js App Router)"]
    FE -->|REST API / JSON| BE["Backend (Express + TypeScript)"]
    BE -->|Prisma ORM| DB[(PostgreSQL)]
    BE --> AUTH["Session / RBAC Middleware"]
    BE --> AUDIT["Audit Logging"]
```

- **Frontend (`cloud-monitor/frontend`)**: Next.js (App Router), React, TypeScript, Tailwind CSS, `next-intl` (English & Marathi), Lucide icons, Framer Motion.
- **Backend (`cloud-monitor/backend`)**: Node.js, Express, TypeScript, Zod request validation, Prisma ORM, role/permission-based access control (RBAC).
- **Database**: PostgreSQL managed via `backend/prisma/schema.prisma`.

---

## 2. User Roles (7 Roles)

Accounts are **invite-only** (no public self-signup). Admins/Department Admins send invites, and users set up their accounts via `/accept-invite`.

| Role | Scope | Primary Responsibility |
| --- | --- | --- |
| `DEPT_NODAL_OFFICER` | Department | Manages department info/projects, drafts & submits cloud requisitions |
| `DEPT_APPROVING_AUTH` | Department | Approves department requisitions and tracks department budget |
| `CSP_PROVIDER` | Cloud Provider | Manages CSP profile, uploads rate card SKUs, submits invoices |
| `MAHAIT_REVIEWER` | MahaIT | Reviews onboarding items, performs technical scrutiny on requisitions |
| `MAHAIT_FINANCE` | MahaIT | Sanctions funds, matches invoices, tracks Dept → MahaIT → CSP payments |
| `MAHAIT_ADMIN` | Platform | Full control: invites, RBAC, department onboarding, approvals, oversight |
| `AUDITOR` | Global Audit | Read-only visibility across audit logs, compliance, analytics, and ledgers |

---

## 3. Core Data Relationships

```mermaid
erDiagram
    Department ||--o{ User : "has"
    Department ||--o{ Project : "owns"
    Department ||--o{ Requisition : "raises"
    Project ||--o{ Requisition : "funds"
    CloudProvider ||--o{ User : "has"
    CloudProvider ||--o{ RateCardItem : "offers"
    CloudProvider ||--o{ Requisition : "selected in"
    Requisition ||--o| WorkOrder : "issues"
    CloudProvider ||--o{ Invoice : "submits"
```

> **Note:** A `Project` belongs to a `Department` and is **not** locked to a single Cloud Provider. The `CloudProvider` is selected when raising a **Requisition**, allowing one project to consume services from multiple CSPs.

---

## 4. End-to-End Portal Workflow

```mermaid
flowchart TD
    A["1. Invite & Account Setup<br/>(/accept-invite)"] --> B["2. Onboarding & Master Data<br/>(Departments → Projects → CSPs → Rate Cards)"]
    B --> C["3. MahaIT Approvals Queue<br/>(PENDING → UNDER_REVIEW → APPROVED)"]
    C --> D["4. Department Requisition<br/>(Select Project + CSP + Approved Rate Card SKUs)"]
    D --> E["5. Requisition Approval Chain<br/>(Dept Approval → MahaIT Scrutiny → Tech → Finance → Work Order)"]
    E --> F["6. Service Delivery & Invoicing<br/>(CSP submits invoice against Work Order)"]
    F --> G["7. Two-Step Payment Flow<br/>(Dept pays MahaIT → MahaIT disburses to CSP)"]
    G --> H["8. Tracking & Audit<br/>(Dashboard, Audit Logs, Analytics, Operations)"]
```

---

## 5. Stage-by-Stage Breakdown

### Stage 1: Onboarding & Registry (`/dashboard/onboarding`)
All registry entities share the status lifecycle: `PENDING` → `UNDER_REVIEW` → `APPROVED` / `REJECTED` / `SUSPENDED`.

1. **Departments** (`/dashboard/onboarding/departments`)
   - **Required**: `code` (unique, uppercase), `name`, `allocatedBudget` (INR).
   - **Optional**: `nameMr` (Marathi), `nodalOfficerEmail`, `gstin` (15-char), `tan` (10-char), `address` (backend supported), `kycDocUrl` (backend supported).
   - **Bulk CSV columns**: `code,name,allocatedBudget,nodalOfficerEmail,gstin,tan`.
   - *Note:* Backend `POST /api/departments` currently restricts creation to `MAHAIT_ADMIN`.

2. **Projects** (`/dashboard/onboarding/projects`)
   - Linked to a `Department` with `code`, `name`, `ddoCode`, `budgetHead`, `sanctionedBudget`, `utilizedBudget`, `validUntil`, `legacyAccount`.

3. **Cloud Service Providers (CSPs)** (`/dashboard/onboarding/csps`)
   - `code`, `name`, `meityEmpanelmentNo` (unique), `gstin`, `pan`, `contactEmail`, `contactPhone`, compliance docs (`agreement`, `securityCertificate`, `residencyDeclaration`, `bankEvidence`, `meityCertUrl`, `kycDocUrl`).

4. **Service Rate Cards** (`/dashboard/onboarding/rate-cards`)
   - Per-CSP SKU catalog: `skuCode`, `serviceCategory`, `serviceName`, `unit`, `unitRate`, `currency` (`INR`), `gstPercent` (default `18.00`), `isApproved`, effective dates.

5. **Approvals Queue** (`/dashboard/onboarding/verification`)
   - Central queue for `MAHAIT_ADMIN` and `MAHAIT_REVIEWER` to verify pending Departments, Projects, and CSPs.

---

### Stage 2: Requisitions / Requirements (`/dashboard/requisitions`)
Departments request cloud resources using approved Rate Card SKUs under their Project budget.

```text
DRAFT
  → SUBMITTED_TO_APPROVING_AUTH
  → DEPT_APPROVED
  → MAHAIT_SCRUTINY
  → TECH_APPROVED
  → FINANCE_SANCTIONED
  → WORK_ORDER_ISSUED
  (or REJECTED at review stages)
```

Each requisition tracks: `requisitionNo`, `departmentId`, `projectId`, `cloudProviderId`, `requestedById`, `lineItems` (JSON), `estimatedMonthlyCost`, `durationMonths`, `totalEstimatedCost`, `gstAmount`, and `grandTotal`.

---

### Stage 3: Billing & Two-Step Payment Flow (`/dashboard/payments`)
MahaIT acts as the central clearing and tracking body between Departments and Cloud Service Providers:

```text
DELIVERY_CONFIRMED
  → INVOICE_SUBMITTED
  → MATCHED
  → APPROVED_FOR_PAYMENT
  → DEPT_PAID_TO_MAHAIT       (Department pays MahaIT)
  → MAHAIT_DISBURSED_TO_CSP   (MahaIT pays the CSP)
  (or DISPUTED)
```

---

### Stage 4: Tracking, Oversight & Administration
| Module | Route | Purpose |
| --- | --- | --- |
| **Dashboard** | `/dashboard` | Role-specific overview & KPIs |
| **Operations** | `/dashboard/operations` | Operational tracking of active cloud services |
| **Analytics** | `/dashboard/analytics` | Spend, utilization, and trend reporting |
| **Audit Logs** | `/dashboard/audit` | Immutable trail of actions across the portal |
| **Office** | `/dashboard/office` | Internal administrative workflows |
| **Users & Invites** | `/dashboard/users` | User management and invite issuance (`MAHAIT_ADMIN`) |
| **RBAC** | `/dashboard/rbac` | Dynamic roles & permission management |
| **Profile** | `/dashboard/profile` | Current user account details |
