# Department Flow — Cloud Monitor Portal

This document describes the complete end-to-end **Department workflow** in the MahaIT Cloud Monitor portal: **Registration & Onboarding → Adding a Project → Submitting a Requirement (Requisition) → Work Order → Delivery & Payment (Leg 1)**.

All UI routes, API endpoints, roles, and statuses below match the current implementation.

---

## 1. End-to-End Flow Overview

```mermaid
flowchart TD
    A["1. Department Registration<br/>(MAHAIT_ADMIN creates dept)"] --> B["Status: PENDING"]
    B --> C["2. Onboarding Verification<br/>(MAHAIT_ADMIN / MAHAIT_REVIEWER)"]
    C -->|Approved| D["Department Status: APPROVED"]
    C -->|Rejected| B1["Status: REJECTED"]

    D --> E["3. Department Users Setup<br/>(Nodal Officer & Approving Auth)"]
    E --> F["4. Add Project<br/>(DEPT_NODAL_OFFICER or MAHAIT_ADMIN)"]
    F --> G["Project Status: PENDING"]
    G --> H["5. Project Verification<br/>(DEPT_APPROVING_AUTH / MAHAIT_REVIEWER / MAHAIT_ADMIN)"]
    H -->|Approved| I["Project Status: APPROVED"]

    I --> J["6. Create Requisition / Requirement<br/>(DEPT_NODAL_OFFICER or MAHAIT_ADMIN)"]
    J --> K["Status: DRAFT"]
    K -->|SUBMIT| L["Status: SUBMITTED_TO_APPROVING_AUTH"]
    L -->|DEPT_APPROVE| M["Status: DEPT_APPROVED"]
    L -->|REJECT| R1["Status: REJECTED"]

    M --> N["7. MahaIT Technical Review<br/>(MAHAIT_REVIEWER / MAHAIT_ADMIN)"]
    N -->|TECH_APPROVED| O["Status: TECH_APPROVED"]
    N -->|TECH_CLARIFICATION| N1["Status: MAHAIT_SCRUTINY"]
    N -->|REJECT| R2["Status: REJECTED"]

    O --> P["8. Finance Sanction & Work Order<br/>(DEPT_APPROVING_AUTH)"]
    P --> Q["Status: FINANCE_SANCTIONED → WORK_ORDER_ISSUED"]

    Q --> S["9. Monthly Usage & Invoice<br/>(CSP_PROVIDER submits)"]
    S --> T["10. Delivery Confirmation & Verification<br/>(DEPT / MAHAIT)"]
    T --> U["11. Leg 1 Payment (Dept → MahaIT/Treasury)<br/>Status: DEPT_PAID_TO_MAHAIT"]
    U --> V["12. Leg 2 Disbursement (MahaIT → CSP)<br/>Status: MAHAIT_DISBURSED_TO_CSP"]
```

---

## 2. Roles Involved in the Department Flow

| Role | Responsibility | Scope |
|---|---|---|
| **MahaIT Super Admin** (`MAHAIT_ADMIN`) | Creates departments, manages users/invites, can approve onboarding/projects and review requisitions. | All departments |
| **MahaIT Technical Reviewer** (`MAHAIT_REVIEWER`) | Verifies department onboarding, projects, CSP rate cards, and performs technical scrutiny of requisitions. | All departments |
| **Department Nodal Officer** (`DEPT_NODAL_OFFICER`) | Registers department projects, drafts & submits cloud requisitions, and confirms monthly service delivery. | Own `departmentId` only |
| **Department Approving Authority** (`DEPT_APPROVING_AUTH`) | Approves/rejects department projects, grants departmental approval on requisitions, sanctions requisitions/Work Orders, and records Leg 1 Treasury remittance. | Own `departmentId` only |
| **Cloud Provider** (`CSP_PROVIDER`) | Supplies approved rate cards, uploads monthly usage sheets, and submits GST invoices against issued Work Orders. | Own `cloudProviderId` only |

> **Optional Dynamic Sub-Roles** (configured in [permissions.ts](backend/src/lib/permissions.ts)): `DEPT_ADMIN`, `DEPT_FINANCE_DDO`, `DEPT_REVIEWER`, `DEPT_AUDITOR`, and `DEPT_SUPERVISOR`.

---

## 3. Step-by-Step Workflow

### Phase 1: Department Registration & Onboarding

1. **Create Department**
   - **Who:** `MAHAIT_ADMIN`
   - **Portal Page:** `/dashboard/onboarding/departments`
   - **API:** `POST /api/departments`
   - **Fields:**
     - `code` (unique department code)
     - `name`, `nameMr` (English & Marathi names)
     - `gstin`, `tan`, `address`
     - `nodalOfficerEmail`
     - `kycDocUrl` (uploaded KYC/authorization document)
     - `allocatedBudget` (stored as decimal)
   - **Initial Status:** `PENDING`
   - **Audit Action:** `DEPARTMENT_CREATED`

2. **Verify / Approve Department Onboarding**
   - **Who:** `MAHAIT_ADMIN` or `MAHAIT_REVIEWER`
   - **Portal Page:** `/dashboard/onboarding/verification`
   - **API:** `PATCH /api/departments/:id/verify`
   - **Statuses:** `PENDING` → `UNDER_REVIEW` → `APPROVED` (or `REJECTED` / `SUSPENDED`)

3. **Onboard Department Officers (Users)**
   - **Who:** `MAHAIT_ADMIN` (or `DEPT_ADMIN` with `users:invite` permission)
   - **Portal Page:** `/dashboard/users` (or `/dashboard/rbac` for invites & sub-roles)
   - **Key Assignment:** Every department user **must** have `departmentId` linked; without it, API routes reject access with `403`.
   - Officers receive credentials / invite links and accept at `/accept-invite`.

---

### Phase 2: Adding a Project

1. **Register Project**
   - **Who:** `DEPT_NODAL_OFFICER` (own department only) or `MAHAIT_ADMIN`
   - **Portal Page:** `/dashboard/onboarding/projects`
   - **API:** `POST /api/projects`
   - **Fields:**
     - `departmentId` (must match user's `departmentId` for department roles)
     - `code` (unique project code)
     - `name`, `nameMr`, `description`
     - `budgetHead`, `ddoCode` (required), `legacyAccount` (optional)
     - `sanctionedBudget` (decimal, must be `> 0`)
     - `validUntil` (required, must be a future date)
   - **Initial Status:** `PENDING`

2. **Approve / Verify Project**
   - **Who:** `DEPT_APPROVING_AUTH`, `MAHAIT_REVIEWER`, or `MAHAIT_ADMIN`
   - **Portal Page:** `/dashboard/onboarding/verification` (or `/dashboard/onboarding/projects`)
   - **API:** `PATCH /api/projects/:id/verify`
   - **Result:** Project becomes `APPROVED` and is eligible for cloud requisitions.
   - **Budget Tracking:** Portal tracks `sanctionedBudget`, `utilizedBudget`, and calculates `availableBudget = sanctionedBudget - utilizedBudget`. Projects reaching **≥ 80%** utilization trigger a budget alert on the dashboard.

---

### Phase 3: Putting a Requirement (Cloud Requisition)

1. **Draft the Requisition**
   - **Who:** `DEPT_NODAL_OFFICER` (own department only) or `MAHAIT_ADMIN`
   - **Portal Page:** `/dashboard/requisitions`
   - **API:** `POST /api/requisitions`
   - **Prerequisites:**
     - Target `project` must belong to the department.
     - Selected `cloudProvider` (CSP) must exist and be onboarded.
     - Line items (`skuCode`, `quantity`, `unitRate`) must match **active, approved INR rate-card SKUs** from that CSP (validated against current rate card and 18% GST in [workflow.ts](backend/src/lib/workflow.ts)).
   - **Fields:**
     - `projectId`, `departmentId` (auto-inferred from project if omitted), `cloudProviderId`
     - `title`, `justification`
     - `lineItems` (BoQ from `/dashboard/onboarding/rate-cards`)
     - `durationMonths`
   - **Auto-Calculated Financials:**
     - `estimatedMonthlyCost`
     - `totalEstimatedCost`
     - `gstAmount` (18%)
     - `grandTotal`
   - **Initial Status:** `DRAFT`

2. **Submit to Approving Authority**
   - **Who:** `DEPT_NODAL_OFFICER` (or `MAHAIT_ADMIN`)
   - **API:** `PATCH /api/requisitions/:id`
   - **Payload:** `{ "action": "SUBMIT", "remarks": "..." }`
   - **Status Transition:** `DRAFT` → `SUBMITTED_TO_APPROVING_AUTH`

3. **Department Internal Approval**
   - **Who:** `DEPT_APPROVING_AUTH` (own department only) or `MAHAIT_ADMIN`
   - **API:** `PATCH /api/requisitions/:id`
   - **Payload:** `{ "action": "DEPT_APPROVE" }` (or `"REJECT"`)
   - **Status Transition:** `SUBMITTED_TO_APPROVING_AUTH` → `DEPT_APPROVED` (or `REJECTED`)

4. **MahaIT Technical Scrutiny**
   - **Who:** `MAHAIT_REVIEWER` or `MAHAIT_ADMIN`
   - **API:** `PATCH /api/requisitions/:id/mahait-review`
   - **Guardrail (Separation of Duties):** Reviewer **cannot** be the same user who requested (`requestedById`) or dept-approved (`deptApprovedBy`) the requisition.
   - **Decisions:**
     - `TECH_APPROVED` → `TECH_APPROVED`
     - `TECH_CLARIFICATION` → `MAHAIT_SCRUTINY`
     - `REJECT` → `REJECTED`

5. **Sanction & Work Order Issuance**
   - **Who:** `DEPT_APPROVING_AUTH`
   - **API:** `PATCH /api/requisitions/:id/sanction`
   - **Status Transition:** `TECH_APPROVED` → `FINANCE_SANCTIONED` → `WORK_ORDER_ISSUED`
   - Generates a **Work Order** (`workOrderNo`, `sanctionedAmount`, `gstAmount`, `totalContractValue`, `validFrom`, `validTo`, and PDF URL).

---

### Phase 4: Post-Work Order (Billing & Leg 1 Payment)

Once the Work Order is issued, the department interacts with billing at `/dashboard/payments` and `/dashboard/operations`:

| Step | Action | Status |
|---|---|---|
| 1 | CSP uploads monthly usage sheet against the active Work Order | Usage recorded |
| 2 | Department confirms service delivery | `DELIVERY_CONFIRMED` |
| 3 | CSP submits GST tax invoice | `INVOICE_SUBMITTED` |
| 4 | Invoice matched & verified against contracted rate cards | `MATCHED` → `APPROVED_FOR_PAYMENT` |
| 5 | **Department records Leg 1 remittance** (Dept → MahaIT/Treasury payment advice & UTR; duplicate UTRs per department are blocked) | `DEPT_PAID_TO_MAHAIT` |
| 6 | MahaIT Finance disburses **Leg 2** net payable amount to CSP (after TDS deductions) | `MAHAIT_DISBURSED_TO_CSP` |

If there is a discrepancy at billing, the invoice can move to `DISPUTED` until resolved.

---

## 4. Requisition Status Reference

```text
DRAFT
  └─ SUBMIT ──────────────────► SUBMITTED_TO_APPROVING_AUTH
                                  ├─ REJECT ──────────► REJECTED
                                  └─ DEPT_APPROVE ────► DEPT_APPROVED
                                                          ├─ TECH_CLARIFICATION ─► MAHAIT_SCRUTINY
                                                          ├─ REJECT ─────────────► REJECTED
                                                          └─ TECH_APPROVED ──────► TECH_APPROVED
                                                                                     └─ sanction ─► FINANCE_SANCTIONED
                                                                                                      └─► WORK_ORDER_ISSUED
```

---

## 5. Key Rules & Guardrails

- **Strict Department Isolation:** `DEPT_NODAL_OFFICER` and `DEPT_APPROVING_AUTH` can only view and act on records matching their own `departmentId`.
- **No Self-Review:** The MahaIT technical reviewer on a requisition cannot be the requester or the department approver.
- **Rate Card Locking:** Line items in a requisition must match active, approved INR rate-card SKUs (with 18% GST). Changing rates after drafting requires refreshing against the catalogue.
- **Optimistic Concurrency:** Critical transitions (technical review, invoice updates) check `updatedAt` timestamps to prevent stale overwrites (`409 Conflict`).
- **Full Audit Trail:** Every creation, approval, rejection, sanction, upload, and payment transition is logged to `AuditLog` with actor, role, timestamp, previous state, and new state.
- **Duplicate UTR Prevention:** Leg 1 department payment references (`deptPaymentRef`) are checked case-insensitively per department to prevent duplicate remittance entries.

---

## 6. Quick Portal Navigation Map (for Department Users)

| Step | Portal Route |
|---|---|
| Dashboard & budget alerts | `/dashboard` |
| Onboarding overview | `/dashboard/onboarding` |
| Department profile | `/dashboard/onboarding/departments` |
| Add & view projects | `/dashboard/onboarding/projects` |
| Browse approved CSPs | `/dashboard/onboarding/csps` |
| Browse approved rate cards | `/dashboard/onboarding/rate-cards` |
| Pending approvals | `/dashboard/onboarding/verification` *(Approving Auth / MahaIT)* |
| Create & track requisitions | `/dashboard/requisitions` |
| Usage & operations | `/dashboard/operations` |
| Invoices & Leg 1 payments | `/dashboard/payments` |
| Officer directory & workload | `/dashboard/office` |
| Reports & analytics | `/dashboard/analytics` |
