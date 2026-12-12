# Business ERP — Multi-Company Management Platform

> A modern, scalable, enterprise-grade Multi-Company Business Management ERP platform built with React, TypeScript, Vite, Tailwind CSS, and shadcn/ui.

---

## 🚀 Overview

**business-erp** is designed from the ground up for multi-entity conglomerates and growing businesses that require centralized governance alongside decentralized operational units.

### Current Milestone: Step 15.3 Completed
- **Responsive SaaS ERP Application Shell**: Collapsible desktop sidebar, mobile overlay drawer, sticky multi-company header, and global notification center.
- **14 Functional Navigation Routes**: Complete routing table with active route highlighting, categorized navigation sections, and domain-scoped preview directories.
- **Enterprise Executive Dashboard**: Real-time multi-company metric cards, recent cross-module activity stream, interactive upcoming task tracker, and quick action workflows.
- **TypeScript Strict Mode**: Zero type errors or warnings with strict type checks across 22+ modules.
- **Design System & Accessible Primitives**: Built on Tailwind CSS v4, HSL design tokens, and Radix UI headless components.

---

## 🧭 Navigation Hierarchy

The application incorporates 14 primary ERP routes organized into clean operational sections:

| Category | Route | Module Title | Description |
|---|---|---|---|
| **Overview** | `/` | **Dashboard** | Executive overview with Total Leads, Active Projects, Pending Tasks, and Monthly Revenue |
| **Operations & Work** | `/crm` | **CRM** | Prospect pipeline, conversion stages, and deals tracking |
| | `/clients` | **Clients** | Customer accounts directory, billing profiles, and retainer SLAs |
| | `/projects` | **Projects** | Commercial engagements, milestone timelines, and budget health |
| | `/services` | **Services** | Standardized catalog, hourly rate cards, and fixed-fee packages |
| | `/tasks` | **Tasks** | Operational sprint board, priorities, and cross-team workflows |
| **People & HR** | `/employees` | **Employees** | Organizational headcount, department rosters, and staff profiles |
| | `/hr` | **HR & Attendance** | Shift logs, biometric timesheets, and leave request management |
| | `/performance` | **Performance** | Quarterly appraisals, OKR scorecards, and competency ratings |
| **Finance & Assets** | `/finance` | **Finance** | Multi-currency general ledger, journal vouchers, AP/AR ledgers |
| | `/payroll` | **Payroll** | Monthly disbursement batches, tax withholdings, and pay slips |
| | `/reports` | **Reports** | Consolidated P&L, balance sheets, and audit filings |
| | `/documents` | **Documents** | Secure corporate document vault, contracts, and compliance archive |
| **Administration** | `/settings` | **Settings** | Multi-tenant preferences, fiscal year calendars, and security policies |
| **Test Lab** | `/ui-foundation` | **UI Foundation** | Interactive design system laboratory exercising all component primitives |

---

## 🛠️ Technology Stack

| Layer | Technology | Version / Specification |
|---|---|---|
| **Core Framework** | React + React DOM | `^19.3.1` |
| **Language** | TypeScript (Strict Mode) | `~7.0.2` |
| **Bundler & Dev Server** | Vite | `^8.3.6` |
| **Styling** | Tailwind CSS v4 + `@tailwindcss/vite` | `^4.3.5` |
| **UI Primitives** | shadcn/ui + Radix UI headless components | Accessible (WCAG 2.1 AA) |
| **Icons** | Lucide React | `^1.78.0` |
| **Routing** | React Router DOM | `^7.18.6` |
| **Notifications** | Sonner | `^2.0.8` |
| **Utilities** | `clsx`, `tailwind-merge`, `class-variance-authority` | Latest |

---

## 📁 Project Structure

```text
business-erp/
├── .env.example                  # Environment variables template (no secrets)
├── .gitignore                    # Production git ignore rules
├── components.json               # shadcn/ui configuration
├── index.html                    # HTML5 entry with Inter font & ERP metadata
├── package.json                  # Dependency declarations & npm scripts
├── README.md                     # Complete project documentation
├── tsconfig.json                 # Root TypeScript project references & path aliases
├── tsconfig.app.json             # Strict TypeScript compiler options for src/
├── tsconfig.node.json            # TypeScript configuration for Vite tools
├── vite.config.ts                # Vite configuration with React, Tailwind v4 & '@' alias
└── src/
    ├── assets/                   # Static assets & logos
    ├── components/
    │   ├── common/               # Generic shared UI elements
    │   ├── layout/               # ERP responsive layout
    │   │   ├── AppLayout.tsx     # Shell with Sidebar, Header, Toaster, and Outlet
    │   │   ├── Header.tsx        # Company switcher, quick search, user menu
    │   │   └── Sidebar.tsx       # Collapsible navigation with all 14 ERP items
    │   └── ui/                   # Reusable shadcn/ui design primitives
    │       ├── badge.tsx         # Status badges (success, warning, destructive, etc.)
    │       ├── button.tsx        # CVA buttons with variants, sizes & loading states
    │       ├── card.tsx          # Card container, headers, and content areas
    │       ├── dialog.tsx        # Accessible modal dialogs (Radix UI)
    │       ├── dropdown-menu.tsx # Accessible context & action menus (Radix UI)
    │       ├── input.tsx         # Text inputs with validation & error states
    │       └── sonner.tsx        # Toaster component container
    ├── config/
    │   └── site.ts               # Site metadata, mock metrics, and multi-tenant seed data
    ├── hooks/
    │   └── use-toast.ts          # Standardized toast notification triggers
    ├── lib/
    │   └── utils.ts              # Class merging helper (`cn`) using clsx & twMerge
    ├── modules/                  # Domain-specific business modules (future phases)
    ├── pages/
    │   ├── DashboardPage.tsx     # Primary executive dashboard
    │   ├── DashboardDemoPage.tsx # Component test laboratory (Step 15.2 showcase)
    │   ├── NotFoundPage.tsx      # 404 error page
    │   └── PlaceholderPage.tsx   # Domain guard component with mock tables & metrics
    ├── routes/
    │   └── index.tsx             # Complete 14-route navigation table
    ├── services/                 # API client & multi-tenant request interceptors
    ├── styles/
    │   └── globals.css           # HSL design tokens, Tailwind v4 @theme, reset
    ├── types/
    │   └── index.ts              # Core ERP TypeScript data contracts
    ├── App.tsx                   # Root application router wrapper
    └── main.tsx                  # Application entrypoint
```

---

## ⚡ Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or later (LTS recommended, tested on v26.13.1)
- **npm**: v9.0.0 or later (tested on v11.20.0)

### Installation
```bash
# Clone the repository
git clone <repository-url>
cd business-erp

# Install dependencies
npm install
```

### Available Scripts

| Command | Action |
|---|---|
| `npm run dev` | Starts Vite local development server (`http://localhost:5173`) |
| `npm run build` | Runs TypeScript build check (`tsc -b`) and bundles for production (`vite build`) |
| `npm run typecheck` | Validates TypeScript types across the project (`tsc --noEmit`) |
| `npm run lint` | Runs the linter (`oxlint`) |
| `npm run preview` | Locally previews the production build output |

---

## 🔒 Security & Architecture Boundaries (Current Milestone)

- **Database Connection**: None connected yet (Supabase/PostgreSQL connection reserved for Phase 2).
- **Business Tables**: No business database tables or migrations created yet.
- **Business Operations**: All CRM, HR, Finance, Inventory, and Payroll records on display use labelled demo data.
- **Authentication**: No authentication backend implemented yet (session mock in place).
- **Secrets Management**: No secrets are committed; use `.env.example` as a baseline for local configuration.

---

## 📄 License
Private & Confidential — Multi-Company Business Management ERP.
