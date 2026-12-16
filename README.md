# Unified Cloud Services Management & Payment Portal (Phase 1 MVP)

**Client:** Maharashtra Information Technology Corporation (MahaIT), Government of Maharashtra  
**Vendor:** PugArch Technology Private Limited  

A centralized, CERT-In & GIGW-aligned cloud governance, requisition, Work Order, and Two-Leg Payment Traceability portal built as a separated **Express + Prisma** backend and **Next.js 15** frontend monorepo.

---

## Architecture Overview

```text
c:\Pugarch\cloud\
├── backend/                 # Standalone Express + TypeScript + Prisma REST API (port 5000)
├── frontend/                # Standalone Next.js 15 + Tailwind + Three.js Web App (port 3000)
├── package.json             # Root monorepo script runner
├── PROJECT_SPEC.md          # Phase 1 technical & functional specification
├── prd.md                   # Product Requirements Document
├── context.md               # Architecture & environment context
├── phases.md                # 5-Sprint execution plan & Phase 2 roadmap
└── memory.md                # Engineering decisions, state machines, & demo accounts
```

### Backend (`backend/`, Port 5000)
- **Runtime:** Express.js + TypeScript
- **Database:** Neon PostgreSQL + Prisma ORM (`@db.Decimal(14, 2)` financial precision)
- **Security:** `helmet`, `cors` (`credentials: true`), `cookie-parser`, `express-rate-limit`, `jose` HTTP-only JWT cookies, `bcryptjs`, and strict 7-role RBAC
- **Financial & Docs:** `decimal.js` (2% IT TDS + 2% GST TDS), `pdf-lib` Work Order PDF generator, `papaparse` CSV rate-card parser, `multer` + `cloudinary` document uploads, and immutable `AuditLog`

### Frontend (`frontend/`, Port 3000)
- **Framework:** Next.js 15 (App Router) + TypeScript + Tailwind CSS
- **UI & Motion:** Shadcn-style components, `lucide-react`, **Three.js** interactive cloud topology visualization, **Lenis** smooth scrolling, and **Framer Motion**
- **Bilingual (EN/MR):** `next-intl` English and Marathi (`मराठी`) localization
- **API Integration:** Connects to Express backend via `NEXT_PUBLIC_API_URL` / `/api` proxy

---

## Getting Started

### 1. Configure Environment Variables
Copy the example environment files and populate your Neon PostgreSQL, JWT, and Cloudinary credentials:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

### 2. Install Dependencies
```bash
cd backend && npm install
cd ../frontend && npm install
```

### 3. Database Setup & Seed
```bash
npm run prisma:generate
# Push schema to Neon PostgreSQL (from backend/)
cd backend && npx prisma db push
# Seed 7 demo role accounts + sample department, project, CSP, Work Order & invoice
npm run prisma:seed
```

### 4. Run Development Servers
Start both the Express API (`http://localhost:5000`) and Next.js frontend (`http://localhost:3000`):
```bash
npm run dev:backend
npm run dev:frontend
```

---

## Demo Accounts (Seeded Password: `Password@123`)

| Role | Email |
|---|---|
| `DEPT_NODAL_OFFICER` | `nodal@mahait.gov.in` |
| `DEPT_APPROVING_AUTH` | `approving@mahait.gov.in` |
| `CSP_PROVIDER` | `csp@cloudpartner.in` |
| `MAHAIT_REVIEWER` | `reviewer@mahait.gov.in` |
| `MAHAIT_FINANCE` | `finance@mahait.gov.in` |
| `MAHAIT_ADMIN` | `admin@mahait.gov.in` |
| `AUDITOR` | `auditor@mahait.gov.in` |
