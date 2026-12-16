# PROJECT_SPEC.md — Unified Cloud Services Management & Payment Portal (Phase 1 MVP)

**Client:** Maharashtra Information Technology Corporation (MahaIT), Government of Maharashtra  
**Vendor:** PugArch Technology Private Limited  
**Document Version:** 1.0.0  
**Scope:** Phase 1 MVP — Unified Cloud Requisition, Technical Scrutiny, Work Order Issuance, Invoice Matching, Two-Leg Payment Traceability, and Immutable Audit Logging

---

## 1. Executive Summary

The **Unified Cloud Services Management & Payment Portal** is a centralized, CERT-In & GIGW-aligned enterprise governance platform for **MahaIT (Government of Maharashtra)**. It standardizes how Maharashtra Government Departments procure MeitY-empaneled cloud infrastructure through MahaIT, how Cloud Service Providers (CSPs) submit rate cards and invoices, and how MahaIT conducts technical scrutiny, issues Work Orders, and tracks **Two-Leg Financial Settlements** (Leg 1: Department → MahaIT; Leg 2: MahaIT → CSP with statutory TDS deductions).

---

## 2. Core Architectural & Engineering Principles

### 2.1 Strict Type Safety (TypeScript + Zod)
- **Separated Monorepo Architecture:**
  - `backend/`: Standalone **Express.js + TypeScript + Prisma** REST API server (port `5000`) with `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, and `multer`.
  - `frontend/`: Standalone **Next.js 15 (App Router) + TypeScript + Tailwind CSS** web application (port `3000`) connecting to Express via `NEXT_PUBLIC_API_URL` / `/api` proxy.
- **End-to-End TypeScript:** Strict mode (`strict: true`) across `backend/` and `frontend/`.
- **Runtime Boundary Validation:** Every Express API request body, query parameter, and `multer` multipart upload is validated at the boundary using **Zod** schemas before any database mutation or business logic executes.
- **Zero Untyped Payloads:** Shared/mirrored Zod schemas in `backend/src/lib/validations.ts` enforce strict server-side API contracts.

### 2.2 Financial Precision (`Decimal(14, 2)` & `decimal.js`)
- **No Native JS Floating-Point Math:** JavaScript `number` (IEEE-754) is strictly prohibited for currency, tax, TDS, GST, or budget calculations.
- **Database Precision:**
  - All monetary, budget, subtotal, GST, TDS, and net payable columns use PostgreSQL `@db.Decimal(14, 2)`.
  - Rate card unit rates (`unitRate`) use `@db.Decimal(12, 2)`.
- **Application-Layer Math:** All arithmetic (line-item totals, 18% GST, 2% Income Tax TDS, 2% GST TDS, net payable, and budget remaining checks) is executed via **`decimal.js`** with `ROUND_HALF_UP` rounding to 2 decimal places.

### 2.3 Immutable Audit Trail (`AuditLog`)
- Every state-changing mutation (authentication events, onboarding approvals, requisition submissions/scrutiny, work order generation, invoice verification, and payment leg transitions) writes an append-only record to `AuditLog`.
- `AuditLog` records capture: `actorId`, `actorRole`, `action`, `entityType`, `entityId`, `previousState` (JSONB), `newState` (JSONB), `ipAddress`, `userAgent`, and `createdAt`.
- No `UPDATE` or `DELETE` operations are exposed on `AuditLog` at the API or service layer.

### 2.4 Bilingual Support (English & Marathi via `next-intl`)
- Full English (`en`) and Marathi (`mr` — मराठी) localization using **`next-intl`**.
- Locale switching persists via cookies/URL or user preference without losing application state.
- All navigation, form labels, status badges, error messages, and dashboard KPIs have `en.json` and `mr.json` message dictionaries.

### 2.5 Security & RBAC (CERT-In Aligned)
- **Authentication:** `bcryptjs` password hashing (cost factor >= 12) and stateless/signed JWT tokens via **`jose`** stored exclusively in **`HTTP-only`, `Secure`, `SameSite=Lax`** cookies (`mahait_session`).
- **Role-Based Access Control (RBAC):** Express middleware (`backend/src/middleware/`) enforces strict role checks across all **7 User Roles**.
- **Security Headers & Rate Limiting:** `helmet`, strict `cors` (`credentials: true`, `FRONTEND_URL`), and `express-rate-limit` on `backend/`, plus security headers in `frontend/`.

---

## 3. User Roles (7 Personas)

| Role Enum | Display Name | Primary Responsibilities |
|---|---|---|
| `DEPT_NODAL_OFFICER` | Department Nodal Officer | Onboards department/projects, drafts and submits cloud requisitions, tracks department payments (Leg 1). |
| `DEPT_APPROVING_AUTH` | Department Approving Authority | Reviews and grants administrative & budget approval for department requisitions before MahaIT scrutiny. |
| `CSP_PROVIDER` | Cloud Service Provider (CSP) | Submits MeitY empanelment & KYC docs, uploads rate cards (CSV/XLSX), submits monthly/milestone invoices against Work Orders. |
| `MAHAIT_REVIEWER` | MahaIT Technical Reviewer | Conducts technical scrutiny of department requisitions, validates BoQ against approved CSP rate cards, recommends/approves or returns with remarks. |
| `MAHAIT_FINANCE` | MahaIT Finance Officer | Issues financial sanction & Work Orders, verifies CSP invoices against Work Orders, records Leg 1 receipt (Dept → MahaIT) and Leg 2 disbursement (MahaIT → CSP with TDS). |
| `MAHAIT_ADMIN` | MahaIT System Administrator | Manages user accounts, approves Department & CSP onboarding, approves CSP rate cards, oversees platform governance. |
| `AUDITOR` | Statutory / CAG Auditor | Read-only access to all dashboards, pending payment aging reports, two-leg payment ledger, and immutable `AuditLog` exports. |

---

## 4. Prisma Schema Blueprint

**Database:** Neon PostgreSQL (`DATABASE_URL` pooled, `DIRECT_URL` direct for migrations).

### 4.1 Enums
- `Role`: `DEPT_NODAL_OFFICER`, `DEPT_APPROVING_AUTH`, `CSP_PROVIDER`, `MAHAIT_REVIEWER`, `MAHAIT_FINANCE`, `MAHAIT_ADMIN`, `AUDITOR`
- `OnboardingStatus`: `PENDING`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `SUSPENDED`
- `RequisitionStatus`: `DRAFT`, `SUBMITTED`, `DEPT_APPROVED`, `TECH_SCRUTINY`, `TECH_APPROVED`, `FINANCE_SANCTIONED`, `WORK_ORDER_ISSUED`, `RETURNED`, `REJECTED`
- `PaymentLedgerStatus`: `PENDING_DEPT_PAYMENT`, `LEG1_RECEIVED`, `LEG2_PROCESSING`, `LEG2_DISBURSED`, `DISPUTED`, `ON_HOLD`

### 4.2 Core Models
1. **`User`**: `id`, `email` (unique), `passwordHash`, `name`, `phone`, `role` (`Role`), `departmentId` (nullable FK), `cloudProviderId` (nullable FK), `isActive`, `lastLoginAt`, `createdAt`, `updatedAt`.
2. **`Department`**: `id`, `name`, `code` (unique), `gstin`, `tan`, `address`, `nodalOfficerName`, `status` (`OnboardingStatus`), `kycDocUrl`, `createdAt`, `updatedAt`.
3. **`Project`**: `id`, `departmentId` (FK), `name`, `code` (unique), `allocatedBudget` (`Decimal(14,2)`), `utilizedBudget` (`Decimal(14,2)`), `startDate`, `endDate`, `status` (`OnboardingStatus`), `createdAt`, `updatedAt`.
4. **`CloudProvider`**: `id`, `name`, `code` (unique), `meityEmpanelmentNo`, `meityValidUntil`, `gstin`, `pan`, `bankAccountNo`, `ifscCode`, `meityCertUrl`, `kycDocUrl`, `status` (`OnboardingStatus`), `createdAt`, `updatedAt`.
5. **`RateCardItem`**: `id`, `cloudProviderId` (FK), `skuCode`, `serviceCategory`, `serviceName`, `unitOfMeasure`, `unitRate` (`Decimal(12,2)`), `gstRate` (`Decimal(5,2)` default 18.00), `isApproved` (boolean), `effectiveFrom`, `effectiveTo`, `createdAt`.
6. **`Requisition`**: `id`, `requisitionNo` (unique), `departmentId` (FK), `projectId` (FK), `cloudProviderId` (FK), `createdById` (FK), `title`, `justification`, `lineItems` (JSONB), `estimatedSubTotal` (`Decimal(14,2)`), `estimatedGst` (`Decimal(14,2)`), `estimatedTotal` (`Decimal(14,2)`), `status` (`RequisitionStatus`), `techRemarks`, `financeRemarks`, `createdAt`, `updatedAt`.
7. **`WorkOrder`**: `id`, `workOrderNo` (unique), `requisitionId` (unique FK), `departmentId` (FK), `cloudProviderId` (FK), `sanctionedAmount` (`Decimal(14,2)`), `issuedById` (FK), `issuedAt`, `validFrom`, `validTo`, `workOrderPdfUrl`, `createdAt`.
8. **`Invoice`**: `id`, `invoiceNo` (unique), `workOrderId` (FK), `cloudProviderId` (FK), `billingPeriodStart`, `billingPeriodEnd`, `baseAmount` (`Decimal(14,2)`), `gstAmount` (`Decimal(14,2)`), `grossAmount` (`Decimal(14,2)`), `itTdsAmount` (`Decimal(14,2)` — 2%), `gstTdsAmount` (`Decimal(14,2)` — 2%), `netPayableToCsp` (`Decimal(14,2)`), `invoiceDocUrl`, `paymentStatus` (`PaymentLedgerStatus`), `leg1UtrNo`, `leg1ReceivedAt`, `leg1Amount` (`Decimal(14,2)`), `leg2UtrNo`, `leg2DisbursedAt`, `leg2Amount` (`Decimal(14,2)`), `createdAt`, `updatedAt`.
9. **`AuditLog`**: `id`, `actorId` (FK), `actorRole` (`Role`), `action`, `entityType`, `entityId`, `previousState` (JSONB), `newState` (JSONB), `ipAddress`, `userAgent`, `createdAt`.

---

## 5. API Endpoints Blueprint (`backend/`, Port 5000)

All endpoints are served by the standalone Express server under `/api/` (proxied by `frontend/` or called via `NEXT_PUBLIC_API_URL`) and return consistent JSON envelopes (`{ success: boolean, data?: T, error?: string, details?: unknown }`).

### 5.1 Authentication & Profile
- `POST /api/auth/login` — Email/password login, sets HTTP-only JWT cookie, logs `LOGIN_SUCCESS` / `LOGIN_FAILED`.
- `POST /api/auth/logout` — Clears auth cookie, logs `LOGOUT`.
- `GET /api/auth/me` — Returns authenticated user profile & role.

### 5.2 Onboarding & Master Data
- `GET /api/departments` & `POST /api/departments` — List/create departments (Admin/Nodal).
- `PATCH /api/departments/[id]/status` — Approve/Reject department onboarding (`MAHAIT_ADMIN`).
- `GET /api/projects` & `POST /api/projects` — List/create department projects with budget allocation.
- `GET /api/csps` & `POST /api/csps` — List/register Cloud Service Providers with MeitY & KYC doc URLs.
- `PATCH /api/csps/[id]/status` — Approve/Reject CSP onboarding (`MAHAIT_ADMIN`).
- `GET /api/csps/[id]/rate-cards` & `POST /api/csps/[id]/rate-cards` — List or bulk-upload CSV/XLSX rate card items.
- `PATCH /api/rate-cards/[id]/approve` — Approve/toggle rate card SKU (`MAHAIT_ADMIN`).

### 5.3 Requisitions, Scrutiny & Work Orders
- `GET /api/requisitions` & `POST /api/requisitions` — List/create cloud requisitions with Zod-validated BoQ line items.
- `GET /api/requisitions/[id]` — Fetch full requisition details & audit history.
- `PATCH /api/requisitions/[id]/transition` — State machine transitions (`SUBMIT`, `DEPT_APPROVE`, `TECH_SCRUTINY`, `TECH_APPROVE`, `FINANCE_SANCTION`, `RETURN`, `REJECT`) with strict role checks.
- `POST /api/work-orders` — Generate Work Order & `pdf-lib` PDF document (uploaded to Cloudinary) from `FINANCE_SANCTIONED` requisition (`MAHAIT_FINANCE`).
- `GET /api/work-orders` & `GET /api/work-orders/[id]` — List/view issued Work Orders & download PDF.

### 5.4 Invoices & Two-Leg Payment Ledger
- `GET /api/invoices` & `POST /api/invoices` — Submit CSP invoice against an active Work Order; auto-computes 18% GST, 2% IT TDS, 2% GST TDS, and `netPayableToCsp` via `decimal.js`.
- `PATCH /api/invoices/[id]/leg1` — Record Leg 1 payment receipt from Department to MahaIT (`leg1UtrNo`, `leg1Amount`, `leg1ReceivedAt`) (`MAHAIT_FINANCE`).
- `PATCH /api/invoices/[id]/leg2` — Record Leg 2 disbursement from MahaIT to CSP (`leg2UtrNo`, `leg2Amount`, `leg2DisbursedAt`) — blocked unless `LEG1_RECEIVED` (`MAHAIT_FINANCE`).

### 5.5 Dashboards, Exports & Audit
- `GET /api/dashboard/summary` — Role-scoped KPIs (budget utilization, pending requisitions, Leg 1/Leg 2 aging).
- `GET /api/audit-logs` — Paginated, filterable immutable audit log feed (`MAHAIT_ADMIN`, `AUDITOR`).
- `POST /api/upload` — Signed/authenticated Cloudinary upload handler for KYC, MeitY certs, and Invoices.

---

## 6. Phase 1 Delivery Plan (5 Sprints)

1. **Sprint 1:** Foundation, Auth (`jose` + HTTP-only cookies), Bilingual UI (`next-intl` EN/MR), RBAC, Landing Page (Three.js + Lenis + Framer Motion).
2. **Sprint 2:** Department, Project & CSP Onboarding, Document Upload (Cloudinary), Bulk Rate Card Parser (CSV/XLSX).
3. **Sprint 3:** Requisition Builder, Department Approval, MahaIT Technical Scrutiny, Financial Sanction & Work Order PDF Engine (`pdf-lib`).
4. **Sprint 4:** Invoice Matching against Work Orders, Statutory TDS Engine (2% IT + 2% GST TDS), Two-Leg Payment Traceability Ledger.
5. **Sprint 5:** Pending Payment Aging Dashboards, Auditor Read-Only Portal, CSV/PDF Reports, Immutable `AuditLog` Viewer & Hardening.
