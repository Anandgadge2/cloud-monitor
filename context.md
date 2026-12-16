# context.md — Technical Architecture & Environment Context

**Project:** MahaIT Unified Cloud Services Management & Payment Portal (Phase 1 MVP)  
**Vendor:** PugArch Technology Private Limited  
**Client:** MahaIT, Government of Maharashtra  

---

## 1. Technology Stack

| Layer | Technology | Purpose & Notes |
|---|---|---|
| **Framework** | Next.js 15 (App Router) | Full-stack React framework with Server Components, Route Handlers (`/api/*`), and Middleware. |
| **Language** | TypeScript (strict mode) | End-to-end type safety across UI, API, Zod schemas, and Prisma types. |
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
├── package.json             # Dependencies & prisma.seed config
├── .env.example             # Environment variable template
├── prisma/
│   ├── schema.prisma        # PostgreSQL schema (9 models, 4 enums)
│   └── seed.ts              # Idempotent seed for 7 roles + sample data
├── messages/
│   ├── en.json              # English localization dictionary
│   └── mr.json              # Marathi localization dictionary
└── src/
    ├── app/
    │   ├── (public)/        # Landing page (Three.js + Lenis + Framer Motion), Login
    │   ├── (portal)/        # Authenticated role-scoped dashboards & modules
    │   └── api/             # RESTful Next.js Route Handlers
    ├── components/
    │   ├── ui/              # Shadcn-style primitives (Button, Card, Table, Badge, Dialog)
    │   ├── three/           # Three.js cloud visualization components
    │   └── layout/          # Sidebar, Header, LanguageSwitcher, GIGW Footer
    └── lib/
        ├── prisma.ts        # Singleton PrismaClient
        ├── auth.ts          # jose JWT sign/verify, cookie helpers, RBAC guards
        ├── money.ts         # decimal.js financial & TDS calculation helpers
        ├── audit.ts         # Immutable AuditLog writer
        ├── cloudinary.ts    # Cloudinary upload/signing helper
        ├── pdf/             # pdf-lib Work Order generator
        └── validations/     # Zod schemas per module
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

1. **Middleware (`src/middleware.ts`):**
   - Extracts `mahait_auth_token` HTTP-only cookie.
   - Verifies JWT signature via `jose` (`HS256`).
   - Enforces route-level role access before rendering `(portal)` pages or executing `/api/*` handlers.
   - Injects security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`).
2. **API Handler Pattern:**
   - Authenticate & check `Role` → Parse & validate input with `zod` → Execute Prisma transaction (`$transaction`) with `decimal.js` math → Write immutable `AuditLog` → Return typed JSON response.

---

## 5. Source Control & Deployment Architecture

- **GitHub Repository Target:** `anandgadge2` (e.g., `github.com/anandgadge2/mahait-cloud-portal` or configured remote).
- **Deployment Target:** Vercel (Next.js 15 native hosting) or containerized Node.js deployment on Maharashtra State Data Centre (MSDC) / MeitY-empaneled cloud.
- **Required Environment Variables (`.env.example`):**
  - `DATABASE_URL` (Neon pooled Postgres URI)
  - `DIRECT_URL` (Neon direct Postgres URI)
  - `JWT_SECRET` (256-bit secret for `jose`)
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
