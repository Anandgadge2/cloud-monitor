# prd.md — Product Requirements Document

**Product:** Unified Cloud Services Management & Payment Portal (Phase 1 MVP)  
**Client:** MahaIT (Maharashtra Information Technology Corporation), Government of Maharashtra  
**Prepared By:** PugArch Technology Private Limited  

---

## 1. Problem Statement

Maharashtra Government Departments procure cloud infrastructure and managed services from MeitY-empaneled Cloud Service Providers (CSPs) through MahaIT. Currently, this lifecycle relies on fragmented spreadsheets, email approvals, manual rate-card checks, and disconnected financial tracking. This creates four critical gaps:
1. **Lack of Rate Card Governance:** Difficulty verifying whether department cloud BoQs match MeitY-empaneled CSP rate cards.
2. **Delayed Work Order Issuance:** Manual handoffs between Department Nodal Officers, Approving Authorities, MahaIT Technical Reviewers, and MahaIT Finance.
3. **Opaque Two-Leg Payments:** MahaIT acts as the nodal intermediary—collecting funds from Departments (**Leg 1**) and disbursing net payments to CSPs after statutory TDS deductions (**Leg 2**). Tracking pending payments, UTR numbers, and aging across both legs is error-prone.
4. **Audit & Compliance Risk:** Absence of an immutable, timestamped audit trail for CAG/statutory audits, alongside strict CERT-In security and GIGW bilingual (English/Marathi) accessibility requirements.

---

## 2. Target Personas (7 Roles)

| Persona | Role Key | Goals & Pain Points |
|---|---|---|
| **Department Nodal Officer** | `DEPT_NODAL_OFFICER` | Needs a guided way to onboard their department/project, select approved CSP SKUs, submit cloud requisitions, and track Leg 1 payment status. |
| **Department Approving Authority** | `DEPT_APPROVING_AUTH` | Needs clear visibility into project budget availability and requisition justification to grant or return administrative approval. |
| **Cloud Service Provider (CSP)** | `CSP_PROVIDER` | Needs to upload MeitY empanelment/KYC docs, bulk-import rate cards, receive Work Orders, submit invoices, and track Leg 2 payouts & TDS deductions. |
| **MahaIT Technical Reviewer** | `MAHAIT_REVIEWER` | Needs to scrutinize incoming requisitions against approved CSP rate cards and technical norms, and either approve or return with structured remarks. |
| **MahaIT Finance Officer** | `MAHAIT_FINANCE` | Needs to issue financial sanctions & Work Order PDFs, match CSP invoices to Work Orders, record Leg 1 UTR receipts, and execute Leg 2 disbursements with exact TDS math. |
| **MahaIT System Administrator** | `MAHAIT_ADMIN` | Needs to verify and approve Department & CSP onboarding, approve CSP rate cards, manage user accounts, and monitor system health. |
| **Auditor (CAG / Internal)** | `AUDITOR` | Needs read-only access to all financial ledgers, pending payment aging buckets, Work Order vs. Invoice reconciliation, and immutable `AuditLog` exports. |

---

## 3. Functional Requirements by Module

### Module 1: Onboarding & Rate Card Management
- **FR-1.1 Department & Project Onboarding:** Departments register with GSTIN, TAN, Nodal Officer details, and KYC documents (stored in Cloudinary). Projects are created under approved departments with `allocatedBudget`.
- **FR-1.2 CSP Onboarding:** CSPs register with MeitY Empanelment Number, validity date, PAN, GSTIN, bank details (Account/IFSC), MeitY certificate, and KYC docs.
- **FR-1.3 Admin Verification:** `MAHAIT_ADMIN` reviews and transitions `OnboardingStatus` (`PENDING` → `UNDER_REVIEW` → `APPROVED` / `REJECTED`).
- **FR-1.4 Bulk Rate Card Upload:** Approved CSPs upload rate cards via CSV/XLSX (`papaparse` / `xlsx`). Each `RateCardItem` includes `skuCode`, `serviceCategory`, `serviceName`, `unitOfMeasure`, `unitRate`, and `gstRate`. Items remain inactive until approved by `MAHAIT_ADMIN`.

### Module 2: Cloud Requisition & Approval Workflow
- **FR-2.1 Requisition Builder:** `DEPT_NODAL_OFFICER` selects an approved Project and approved CSP, adds approved `RateCardItem` SKUs with quantities and duration, and enters technical justification.
- **FR-2.2 Real-Time Cost & Budget Check:** System calculates `estimatedSubTotal`, `estimatedGst` (18%), and `estimatedTotal` using `decimal.js`, verifying that `estimatedTotal <= (allocatedBudget - utilizedBudget)`.
- **FR-2.3 Department Approval:** `DEPT_APPROVING_AUTH` reviews `SUBMITTED` requisitions and transitions them to `DEPT_APPROVED` or `RETURNED`.

### Module 3: MahaIT Technical Scrutiny
- **FR-3.1 Scrutiny Queue:** `MAHAIT_REVIEWER` views `DEPT_APPROVED` requisitions, inspects line-item quantities and unit rates against the CSP's approved rate card, and records `techRemarks`.
- **FR-3.2 Scrutiny Decision:** Transitions requisition to `TECH_APPROVED` (forwarded to Finance) or `RETURNED` (sent back to Nodal Officer with mandatory remarks).

### Module 4: Financial Sanction & Work Order PDF Engine
- **FR-4.1 Financial Sanction:** `MAHAIT_FINANCE` reviews `TECH_APPROVED` requisitions, verifies budget & compliance, and marks as `FINANCE_SANCTIONED`.
- **FR-4.2 Work Order Generation:** System generates a unique `workOrderNo` (e.g., `WO/MAHAIT/2026-27/0001`), updates project `utilizedBudget`, and generates an official **Work Order PDF** using `pdf-lib` containing Department, Project, CSP, sanctioned amount, validity dates, and BoQ table.
- **FR-4.3 Document Persistence:** Generated PDF is uploaded to Cloudinary (`workOrderPdfUrl`) and made downloadable by the Department, CSP, MahaIT, and Auditor.

### Module 5: Invoice Matching & Two-Leg Payment Traceability Ledger
- **FR-5.1 Invoice Submission & Matching:** `CSP_PROVIDER` submits an invoice against an active `WorkOrder` with billing period, `baseAmount`, and `invoiceDocUrl`. System validates that cumulative invoiced amount does not exceed `sanctionedAmount`.
- **FR-5.2 Statutory Tax & TDS Calculation:** Using `decimal.js`:
  - `gstAmount` = 18% of `baseAmount`
  - `grossAmount` = `baseAmount + gstAmount`
  - `itTdsAmount` = 2% of `baseAmount` (Section 194C/194J)
  - `gstTdsAmount` = 2% of `baseAmount` (Section 51 CGST/SGST)
  - `netPayableToCsp` = `grossAmount - itTdsAmount - gstTdsAmount`
- **FR-5.3 Two-Leg Payment State Machine:**
  - **Initial State:** `PENDING_DEPT_PAYMENT`
  - **Leg 1 (Dept → MahaIT):** `MAHAIT_FINANCE` records `leg1UtrNo`, `leg1Amount`, and `leg1ReceivedAt` → transitions status to `LEG1_RECEIVED`.
  - **Leg 2 (MahaIT → CSP):** Guarded rule—Leg 2 cannot be disbursed until `LEG1_RECEIVED`. `MAHAIT_FINANCE` records `leg2UtrNo`, `leg2Amount` (matching `netPayableToCsp`), and `leg2DisbursedAt` → transitions status to `LEG2_DISBURSED`.

### Module 6: Auditor & Pending Payment Dashboards
- **FR-6.1 Role-Specific Dashboards:** Tailored KPI cards and tables for each of the 7 roles.
- **FR-6.2 Pending Payment Aging:** Categorizes unpaid Leg 1 and Leg 2 invoices into aging buckets (`0-15 days`, `16-30 days`, `31-60 days`, `60+ days`).
- **FR-6.3 Auditor Portal & Exports:** `AUDITOR` has read-only access to all ledgers, reconciliation views, and CSV/XLSX exports, plus full filtering of the immutable `AuditLog`.

---

## 4. Non-Functional Requirements

| Category | Requirement |
|---|---|
| **GIGW Compliance** | Guidelines for Indian Government Websites: high-contrast accessible UI, keyboard navigation, semantic HTML, clear breadcrumb/status indicators, and bilingual English/Marathi support. |
| **CERT-In Security** | HTTP-only `Secure` JWT cookies, `bcryptjs` password hashing, strict RBAC on every API route, Zod input sanitization, security headers, and immutable `AuditLog` with IP/User-Agent capture. |
| **Bilingual (EN/MR)** | Seamless toggle between English (`en`) and Marathi (`mr`) using `next-intl` across all UI labels, navigation, and statuses. |
| **Visual & UX Polish** | Interactive **Three.js** cloud infrastructure topology visualization on the portal landing/hero experience, **Lenis** smooth scrolling, and **Framer Motion** micro-interactions. |
| **Financial Accuracy** | Zero floating-point drift; `Decimal(14, 2)` in PostgreSQL and `decimal.js` in TypeScript. |
| **Performance** | Server-side rendering with Next.js 15 App Router, pooled Neon PostgreSQL connections, and responsive layouts for desktop and tablet. |
