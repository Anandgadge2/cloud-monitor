# context.md — Technical Architecture & Environment Context

**Project:** MahaIT Unified Cloud Services Management & Payment Portal (Phase 1 MVP)  
**Vendor:** PugArch Technology Private Limited  
**Client:** MahaIT, Government of Maharashtra  

---

## 1. Technology Stack

| Layer | Technology | Purpose & Notes |
|---|---|---|
| **Backend API** | Express.js + TypeScript | Standalone REST API server (`backend/`, port 5000) with `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, and `multer`. |
| **Frontend Web App** | Next.js 15 (App Router) + TypeScript | Standalone React web application (`frontend/`, port 3000) connecting to Express via `NEXT_PUBLIC_API_URL` / `/api` proxy. |
| **Language** | TypeScript (strict mode) | End-to-end type safety across `backend/` and `frontend/`, Zod schemas, and Prisma types. |
| **Styling & UI** | Tailwind CSS + Shadcn-style components | Utility-first styling with `clsx` + `tailwind-merge`, `lucide-react` icons, and GIGW-accessible color contrast. |
| **3D & Motion** | Three.js (`three`), Framer Motion, Lenis | Interactive 3D cloud topology canvas on the landing hero, smooth scroll (`lenis`), and fluid UI transitions (`framer-motion`). |
| **Internationalization** | `next-intl` | Bilingual English (`en`) and Marathi (`mr`) UI dictionaries and locale persistence. |
| **Database & ORM** | Neon PostgreSQL + Prisma ORM | Serverless Postgres with `DATABASE_URL` (pooled) and `DIRECT_URL` (direct migrations). |
| **Validation & Math** | `zod`, `decimal.js` | Runtime schema validation and arbitrary-precision decimal arithmetic (`Decimal(14, 2)`). |
| **Authentication** | `jose` (JWT) + `bcryptjs` | Stateless signed JWTs stored in `HTTP-only`, `Secure`, `SameSite=Lax` cookies; bcrypt password hashing. |
| **File Storage** | Cloudinary (`cloudinary`) | Secure cloud storage for CSP MeitY certificates (`meityCertUrl`), KYC docs (`kycDocUrl`), Invoices (`invoiceDocUrl`), and generated Work Order PDFs (`workOrderPdfUrl`). |
| **Document & Data Processing** | `pdf-lib`, `papaparse`, `xlsx` | Server-side Work Order PDF generation and CSV/XLSX rate card & report parsing/export. |

---

## 2. Directory Structure (`c:\Pugarch\cloud`)

```text
c:\Pugarch\cloud\
├── PROJECT_SPEC.md          # Phase 1 technical & functional specification
├── prd.md                   # Product Requirements Document
├── context.md               # Architecture & environment context (this file)
├── phases.md                # 5-Sprint execution plan & Phase 2 roadmap
├── memory.md                # Engineering decisions, state machines, & demo accounts
├── README.md                # Monorepo setup, scripts, and developer guide
├── package.json             # Root monorepo script runner (dev/build/prisma)
├── backend/                 # Standalone Express + TypeScript + Prisma REST API (port 5000)
│   ├── package.json         # Backend dependencies (express, helmet, cors, multer, prisma, etc.)
│   ├── tsconfig.json
│   ├── .env.example         # PORT, FRONTEND_URL, DATABASE_URL, DIRECT_URL, JWT_SECRET, CLOUDINARY_*
│   ├── prisma/
│   │   ├── schema.prisma    # PostgreSQL schema (9 models, 4 enums)
│   │   └── seed.ts          # Idempotent seed for 7 roles + sample data
│   └── src/
│       ├── index.ts         # Express app entry point (Helmet, CORS, rate-limit, routes)
│       ├── routes/          # Modular Express routers (/api/auth, /api/departments, etc.)
│       ├── middleware/      # JWT auth, RBAC guards, Multer upload, error handler
│       └── lib/             # prisma, auth, rbac, audit, finance, cloudinary, pdf, validations, csv
└── frontend/                # Standalone Next.js 15 + Tailwind + Three.js Web App (port 3000)
    ├── package.json         # Frontend dependencies (next, react, next-intl, three, lenis, framer-motion)
    ├── next.config.ts       # Next.js config & /api proxy rewrite to Express backend
    ├── .env.example         # NEXT_PUBLIC_API_URL
    └── src/
        ├── app/             # App Router pages (landing, login, role-scoped dashboards)
        ├── components/      # Shadcn-style UI, Three.js cloud canvas, layout & language switcher
        ├── i18n/ & messages/# next-intl EN (en.json) & Marathi (mr.json) dictionaries
        └── lib/             # API client & UI utilities (utils.ts)
```

---

## 3. Database & Storage Architecture

### 3.1 Neon PostgreSQL
- **Pooled Connection (`DATABASE_URL`):** Used by Next.js Route Handlers and Server Components via PgBouncer pooling to prevent connection exhaustion in serverless environments.
- **Direct Connection (`DIRECT_URL`):** Used by `prisma migrate` / `prisma db push` for schema DDL operations.
- **Precision:** All financial columns use `@db.Decimal(14, 2)` (and `@db.Decimal(12, 2)` for `RateCardItem.unitRate`).

### 3.2 Cloudinary Document Storage
- Stores binary artifacts outside PostgreSQL to keep database size lean:
  - `mahait/kyc/` — Department & CSP KYC documents (`kycDocUrl`)
  - `mahait/meity/` — MeitY empanelment certificates (`meityCertUrl`)
  - `mahait/work-orders/` — Server-generated Work Order PDFs (`workOrderPdfUrl`)
  - `mahait/invoices/` — CSP uploaded tax invoices (`invoiceDocUrl`)

---

## 4. Security & Request Lifecycle

1. **Frontend Proxy / CORS (`frontend/` → `backend/`):**
   - `frontend/` (port 3000) communicates with `backend/` (port 5000) via `NEXT_PUBLIC_API_URL` or Next.js `/api/*` rewrites, forwarding credentials (`credentials: 'include'`) so `HTTP-only` cookies are preserved.
   - `backend/` configures `cors({ origin: process.env.FRONTEND_URL, credentials: true })`, `helmet()`, `cookie-parser`, and `express-rate-limit`.
2. **Backend Auth & RBAC Middleware (`backend/src/middleware/`):**
   - Extracts `mahait_session` HTTP-only cookie.
   - Verifies JWT signature via `jose` (`HS256`).
   - Enforces strict `Role` checks on every Express router.
3. **Express Route Handler Pattern:**
   - Authenticate & check `Role` → Parse & validate input with `zod` (or `multer` for multipart uploads) → Execute Prisma transaction (`$transaction`) with `decimal.js` math → Write immutable `AuditLog` → Return typed JSON response.

---

## 5. Source Control & Deployment Architecture

- **GitHub Repository Target:** `anandgadge2` (e.g., `github.com/anandgadge2/mahait-cloud-portal` or configured remote).
- **Deployment Target:**
  - `frontend/`: Vercel (Next.js 15 native hosting) or MSDC / MeitY-empaneled cloud.
  - `backend/`: Standalone Node.js/Express container or service (Render / Railway / AWS ECS / MSDC VM) with `PORT=5000`.
- **Required Environment Variables:**
  - `backend/.env.example`: `PORT=5000`, `FRONTEND_URL=http://localhost:3000`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
  - `frontend/.env.example`: `NEXT_PUBLIC_API_URL=http://localhost:5000`.
