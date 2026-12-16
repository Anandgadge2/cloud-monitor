# memory.md — Project Memory & Engineering Decisions Log

**Project:** MahaIT Unified Cloud Services Management & Payment Portal (Phase 1 MVP)  
**Client:** MahaIT, Government of Maharashtra  
**Vendor:** PugArch Technology Private Limited  

---

## 1. Schema & Database Conventions

- **PostgreSQL Provider:** Neon Serverless PostgreSQL (`DATABASE_URL` pooled via PgBouncer; `DIRECT_URL` direct for `prisma migrate` / `db push`).
- **Monetary Column Types:**
  - All currency, budget, subtotal, GST, TDS, gross, net payable, and leg payment fields MUST use `@db.Decimal(14, 2)`.
  - `RateCardItem.unitRate` MUST use `@db.Decimal(12, 2)`.
  - `RateCardItem.gstRate` uses `@db.Decimal(5, 2)` (default `18.00`).
- **Document Storage:** Binary files (KYC, MeitY certificates, Invoices, Work Order PDFs) are never stored as `BYTEA` in Postgres; they are uploaded to **Cloudinary** and stored as HTTPS URLs (`kycDocUrl`, `meityCertUrl`, `invoiceDocUrl`, `workOrderPdfUrl`).
- **Immutability:** `AuditLog` is strictly append-only. Never expose `PUT`, `PATCH`, or `DELETE` endpoints for `AuditLog`.

---

## 2. `decimal.js` Financial Rules

- **Strict Prohibition:** Never use native JavaScript `number` arithmetic (`+`, `-`, `*`, `/`) for any monetary or tax calculation.
- **Configuration:**
  - Always instantiate `new Decimal(value.toString())` from Prisma `Decimal` or Zod-validated numeric strings.
  - Round all final currency outputs using `.toDecimalPlaces(2, Decimal.ROUND_HALF_UP)`.
  - Persist to Prisma as string or `Prisma.Decimal` to avoid IEEE-754 precision loss.

---

## 3. Statutory TDS & Invoice Calculation Rules

For every CSP `Invoice` with taxable `baseAmount`:

| Component | Formula | Notes |
|---|---|---|
| **Base Amount** | `B = Decimal(baseAmount)` | Must not exceed remaining Work Order balance. |
| **GST (18%)** | `G = B * 0.18` | Rounded to 2 decimal places (`ROUND_HALF_UP`). |
| **Gross Invoice Amount** | `Gross = B + G` | Total amount billed by CSP & payable by Dept in Leg 1. |
| **Income Tax TDS (2%)** | `IT_TDS = B * 0.02` | Deducted on `baseAmount` (excluding GST) per Income Tax Act. |
| **GST TDS (2%)** | `GST_TDS = B * 0.02` | Deducted on `baseAmount` (1% CGST + 1% SGST) per Section 51 of CGST Act. |
| **Net Payable to CSP (Leg 2)** | `Net = Gross - IT_TDS - GST_TDS` | Exact amount disbursed by MahaIT to CSP in Leg 2. |

*Example (`baseAmount = 100,000.00`):*
- `gstAmount` = `18,000.00` → `grossAmount` = `118,000.00`
- `itTdsAmount` = `2,000.00`, `gstTdsAmount` = `2,000.00`
- `netPayableToCsp` = `114,000.00`

---

## 4. Two-Leg Payment State Machine

```text
PENDING_DEPT_PAYMENT
   │
   ├──[MAHAIT_FINANCE records Leg 1 UTR + Amount (Dept → MahaIT)]──▶ LEG1_RECEIVED
   │                                                                      │
   │                                  [MAHAIT_FINANCE initiates/records]──┼──▶ LEG2_PROCESSING (optional)
   │                                                                      │
   │                                  [MAHAIT_FINANCE records Leg 2 UTR]──▼
   │                                                                LEG2_DISBURSED (Terminal)
   │
   └──[Dispute / Hold by Finance or Admin]──▶ DISPUTED / ON_HOLD
```

**Hard Invariants:**
1. `LEG2_DISBURSED` is **strictly blocked** unless `paymentStatus === 'LEG1_RECEIVED'` (or `'LEG2_PROCESSING'` after Leg 1).
2. `leg1Amount` must match `grossAmount` (or be explicitly reconciled).
3. `leg2Amount` must match `netPayableToCsp`.

---

## 5. Requisition State Machine

```text
DRAFT ──(DEPT_NODAL_OFFICER)──▶ SUBMITTED
  ▲                                 │
  │                    (DEPT_APPROVING_AUTH)
  │                         ┌───────┴───────┐
  │                         ▼               ▼
  └──── RETURNED ◀────── (Return)      DEPT_APPROVED
            ▲                               │
            │                      (MAHAIT_REVIEWER)
            │                       ┌───────┴───────┐
            └─────────── (Return) ──┘               ▼
                                              TECH_APPROVED
                                                    │
                                            (MAHAIT_FINANCE)
                                            ┌───────┴───────┐
                                            ▼               ▼
                                    FINANCE_SANCTIONED   REJECTED
                                            │
                                    (Work Order PDF)
                                            ▼
                                    WORK_ORDER_ISSUED
```

---

## 6. RBAC Matrix (7 Roles)

| Capability | `DEPT_NODAL` | `DEPT_APPROV` | `CSP` | `MAHAIT_REV` | `MAHAIT_FIN` | `MAHAIT_ADMIN` | `AUDITOR` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Dept / Project Onboard | Create | View | - | View | View | Approve | Read |
| CSP & Rate Card Onboard | View Approved | View Approved | Create / Upload | View | View | Approve | Read |
| Requisition Create/Submit | Create / Submit | View | - | View | View | View | Read |
| Dept Approval | - | Approve / Return | - | - | - | - | Read |
| Technical Scrutiny | - | - | - | Approve / Return | - | - | Read |
| Finance Sanction & Work Order | View | View | View Own | View | Issue | View | Read |
| Invoice Submit | View | View | Create Own | - | View | View | Read |
| Leg 1 & Leg 2 Payment | View Own | View Own | View Own | - | Record | View | Read |
| AuditLog & Aging Reports | - | - | - | - | View | Full | Full (RO) |

---

## 7. Architecture, Integration & Demo Account Notes

- **Separated Monorepo Layout:**
  - `backend/`: Standalone Express + TypeScript + Prisma REST API on port `5000` (`helmet`, `cors` with `credentials: true`, `cookie-parser`, `express-rate-limit`, `multer`, `decimal.js`, `pdf-lib`, `papaparse`, `cloudinary`).
  - `frontend/`: Standalone Next.js 15 + Tailwind CSS + Three.js + Lenis + Framer Motion + `next-intl` web app on port `3000`, connecting to Express via `NEXT_PUBLIC_API_URL` / `/api` proxy.
- **Cloudinary:** Uses server-side signed/authenticated upload via `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (with `multer` memory/file handling in `backend/`).
- **GitHub Target:** `anandgadge2`
- **Seeded Demo Accounts (`backend/prisma/seed.ts` — Password: `Password@123`):**
  - `nodal@mahait.gov.in` (`DEPT_NODAL_OFFICER`)
  - `approving@mahait.gov.in` (`DEPT_APPROVING_AUTH`)
  - `csp@cloudpartner.in` (`CSP_PROVIDER`)
  - `reviewer@mahait.gov.in` (`MAHAIT_REVIEWER`)
  - `finance@mahait.gov.in` (`MAHAIT_FINANCE`)
  - `admin@mahait.gov.in` (`MAHAIT_ADMIN`)
  - `auditor@mahait.gov.in` (`AUDITOR`)
