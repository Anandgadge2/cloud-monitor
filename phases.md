# phases.md — Phase 1 Sprint Breakdown & Phase 2 Roadmap

**Project:** MahaIT Unified Cloud Services Management & Payment Portal  
**Client:** MahaIT, Government of Maharashtra  
**Vendor:** PugArch Technology Private Limited  

---

## Phase 1 MVP — 5-Sprint Execution Plan

### Sprint 1: Foundation, Auth, Bilingual UI & RBAC
**Goal:** Establish the Next.js 15 + Neon PostgreSQL + Prisma foundation, CERT-In authentication, RBAC middleware, bilingual EN/MR switching, and public landing experience.
- **Deliverables:**
  - `prisma/schema.prisma` with all 9 models & 4 enums validated and seeded (`prisma/seed.ts`) with 7 demo role accounts.
  - `src/lib/auth.ts`: `bcryptjs` verification, `jose` JWT signing/verification, `HTTP-only` cookie session management.
  - `src/middleware.ts`: Route protection and role-based access enforcement + CERT-In security headers.
  - `next-intl` configuration with `messages/en.json` and `messages/mr.json` and a live EN/MR language switcher.
  - Public Landing Page featuring **Three.js** interactive cloud architecture visualization, **Lenis** smooth scrolling, **Framer Motion** animations, and GIGW-compliant footer/accessibility cues.
  - Login page with quick-fill or clean credential flow for the 7 personas.
- **Acceptance Criteria:**
  - All 7 seeded users can log in and receive role-scoped dashboards; unauthorized routes return `401`/`403`.
  - Switching between English and Marathi updates navigation, labels, and status badges without errors.
  - `LOGIN_SUCCESS` and `LOGIN_FAILED` events are recorded in `AuditLog`.

---

### Sprint 2: Department, Project & CSP Onboarding
**Goal:** Enable onboarding of Government Departments, Projects with budgets, Cloud Service Providers (CSPs), document uploads, and bulk rate card management.
- **Deliverables:**
  - Cloudinary upload integration (`POST /api/upload`) for `kycDocUrl` and `meityCertUrl`.
  - Department & Project onboarding forms and APIs (`/api/departments`, `/api/projects`) with `Decimal(14,2)` budget tracking.
  - CSP onboarding workflow (`/api/csps`) capturing MeitY empanelment number, validity, GSTIN, PAN, and bank IFSC/account.
  - `MAHAIT_ADMIN` approval queue to transition `OnboardingStatus` (`PENDING` → `APPROVED` / `REJECTED`).
  - Bulk Rate Card CSV/XLSX parser (`papaparse` / `xlsx`) and `MAHAIT_ADMIN` SKU approval workflow (`/api/csps/[id]/rate-cards`).
- **Acceptance Criteria:**
  - Only `APPROVED` Departments, Projects, CSPs, and Rate Card SKUs appear in the Requisition Builder.
  - Uploading a malformed CSV/XLSX returns row-level Zod validation errors.
  - Every onboarding approval/rejection writes an `AuditLog` entry.

---

### Sprint 3: Requisition, MahaIT Technical Scrutiny & Work Order Engine
**Goal:** Implement the end-to-end procurement workflow from requisition drafting to official Work Order PDF issuance.
- **Deliverables:**
  - Requisition Builder UI & API (`/api/requisitions`) with dynamic BoQ line items, `decimal.js` subtotal/18% GST/total calculation, and remaining project budget validation.
  - State machine transition API (`/api/requisitions/[id]/transition`) enforcing role permissions:
    - `DRAFT` → `SUBMITTED` (`DEPT_NODAL_OFFICER`)
    - `SUBMITTED` → `DEPT_APPROVED` / `RETURNED` (`DEPT_APPROVING_AUTH`)
    - `DEPT_APPROVED` → `TECH_SCRUTINY` → `TECH_APPROVED` / `RETURNED` (`MAHAIT_REVIEWER`)
    - `TECH_APPROVED` → `FINANCE_SANCTIONED` / `REJECTED` (`MAHAIT_FINANCE`)
  - Work Order PDF Engine (`src/lib/pdf/` using `pdf-lib`) triggered on Work Order issuance (`/api/work-orders`), uploading the generated PDF to Cloudinary (`workOrderPdfUrl`) and incrementing `Project.utilizedBudget` atomically.
- **Acceptance Criteria:**
  - Requisitions exceeding available project budget are blocked server-side.
  - Returned requisitions carry mandatory remarks and can be edited & re-submitted by `DEPT_NODAL_OFFICER`.
  - Generated Work Order PDFs contain accurate BoQ totals, Work Order number, and are downloadable by authorized roles.

---

### Sprint 4: Invoice Matching & Two-Leg Payment Traceability Ledger
**Goal:** Automate CSP invoice matching against Work Orders, statutory TDS calculations, and Two-Leg financial settlement tracking.
- **Deliverables:**
  - CSP Invoice submission form & API (`/api/invoices`) with `invoiceDocUrl` upload and cumulative Work Order cap validation (`sum(invoices) <= WorkOrder.sanctionedAmount`).
  - `decimal.js` Statutory TDS Engine:
    - 18% GST, 2% IT TDS, 2% GST TDS, and `netPayableToCsp`.
  - Two-Leg Payment Ledger UI & APIs for `MAHAIT_FINANCE`:
    - `PATCH /api/invoices/[id]/leg1`: Records Department → MahaIT receipt (`leg1UtrNo`, `leg1Amount`, `leg1ReceivedAt`) → `LEG1_RECEIVED`.
    - `PATCH /api/invoices/[id]/leg2`: Records MahaIT → CSP disbursement (`leg2UtrNo`, `leg2Amount`, `leg2DisbursedAt`) → `LEG2_DISBURSED`.
- **Acceptance Criteria:**
  - Attempting to disburse Leg 2 before `LEG1_RECEIVED` is strictly rejected with `400 Bad Request`.
  - All currency & TDS values match `decimal.js` `ROUND_HALF_UP` precision to 2 decimal places.
  - Both Leg 1 and Leg 2 UTR numbers are immutable once settled and logged in `AuditLog`.

---

### Sprint 5: Pending Payment Dashboards, Reports & Audit Logs
**Goal:** Deliver executive/auditor visibility, pending payment aging analytics, exportable reports, and production hardening.
- **Deliverables:**
  - Pending Payment Aging Dashboard (`0-15`, `16-30`, `31-60`, `60+` days) for Leg 1 (pending from Departments) and Leg 2 (pending to CSPs).
  - Read-only `AUDITOR` portal with full Work Order ↔ Invoice ↔ Two-Leg UTR reconciliation.
  - CSV/XLSX export utilities for Payment Ledgers and Audit Logs.
  - Immutable `AuditLog` Viewer (`/api/audit-logs`) with filters by actor role, action, entity type, and date range.
  - Final security, GIGW accessibility, and TypeScript/build verification (`npm run build`, `npx prisma validate`).
- **Acceptance Criteria:**
  - `AUDITOR` has zero mutation capabilities across all UI and API endpoints.
  - All 5 core workflows pass end-to-end verification with zero TypeScript or runtime errors.

---

## Phase 2 Roadmap (Post-MVP Enhancements)

1. **Automated CSP Usage Metering (API Sync):** Direct ingestion of daily cloud consumption metrics from AWS/Azure/GCP/MeitY CSP billing APIs for automated invoice pre-verification.
2. **PFMS / GRAS / Treasury Integration:** Automated e-challan and UTR reconciliation with Government of Maharashtra Treasury (GRAS) and PFMS systems.
3. **e-Sign / DSC Integration:** Aadhaar e-Sign and USB Digital Signature Certificate (DSC) signing for Work Orders and Financial Sanctions.
4. **SLA Escalation & Notifications:** Automated email/SMS/WhatsApp alerts for pending technical scrutiny, approaching project budget exhaustion (80%/95% thresholds), and Leg 1 payment aging > 30 days.
5. **AI-Assisted BoQ Anomaly Detection:** Flagging unusual VM/storage sizing or unit-rate deviations during MahaIT technical scrutiny.
