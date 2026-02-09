# Personal Finance Tracker

A portfolio-grade personal finance web application built with Next.js 14, TypeScript, Prisma, and PostgreSQL. Features include secure password authentication, CSV transaction import with deduplication, automatic merchant normalization, a rules engine for categorization, budgeting with variance analysis, and interactive dashboards.

## Features

- **🔐 Secure Authentication** - Argon2id password hashing, HttpOnly session cookies, rate limiting
- **📊 CSV Import** - Robust parsing with PapaParse, SHA-256 fingerprint-based deduplication
- **🏪 Merchant Normalization** - Automatic cleanup of transaction descriptions, alias support
- **⚙️ Rules Engine** - Automatic categorization with conditions and actions, audit trail
- **💰 Budgeting** - Monthly budgets with category breakdown and variance analysis
- **📈 Interactive Dashboards** - ECharts visualizations for spending trends, cash flow, top merchants

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript 5.3
- **Database**: PostgreSQL with Prisma ORM
- **Styling**: Tailwind CSS
- **Charts**: ECharts via echarts-for-react
- **Validation**: Zod
- **CSV Parsing**: PapaParse
- **Password Hashing**: Argon2 (argon2id variant)

## Prerequisites

- Node.js 18+ 
- PostgreSQL 14+ (local or managed like Neon/Supabase)
- npm or yarn

## Local Development Setup

### 1. Clone and Install

```bash
git clone <repository-url>
cd PersoanlAccountant
npm install
```

### 2. Configure Environment Variables

Copy the example environment file:

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
# Database connection string
DATABASE_URL="postgresql://user:password@localhost:5432/personal_finance?schema=public"

# Session secret - generate with: openssl rand -base64 32
SESSION_SECRET="your-secret-key-at-least-32-characters"

# App URL (for cookies)
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Optional: Seed credentials
SEED_EMAIL="admin@example.com"
SEED_PASSWORD="changeme123"
```

### 3. Set Up Database

Run Prisma migrations to create database tables:

```bash
npx prisma migrate dev --name init
```

Generate Prisma client:

```bash
npx prisma generate
```

### 4. Seed Initial User

Create your first user account:

```bash
npx tsx prisma/seed.ts
```

This creates:
- A user with email `admin@example.com` (or `SEED_EMAIL`)
- Default categories (Groceries, Dining, Transportation, etc.)
- A default checking account

### 5. Start Development Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) and log in with the seeded credentials.

## Project Structure

```
src/
├── app/
│   ├── api/                    # API routes
│   │   ├── auth/               # Login, logout, me
│   │   ├── budgets/            # Budgets CRUD + comparison
│   │   ├── categories/         # Categories CRUD
│   │   ├── dashboard/          # Dashboard data endpoints
│   │   ├── import/             # CSV import handler
│   │   ├── merchants/          # Merchants + aliases
│   │   ├── rules/              # Rules CRUD + run
│   │   └── transactions/       # Transactions list + update
│   ├── (dashboard)/            # Protected dashboard routes
│   │   ├── layout.tsx          # Sidebar navigation
│   │   ├── page.tsx            # Main dashboard
│   │   ├── budgets/
│   │   ├── categories/
│   │   ├── import/
│   │   ├── merchants/
│   │   ├── rules/
│   │   └── transactions/
│   ├── login/                  # Login page
│   ├── globals.css             # Tailwind + custom styles
│   └── layout.tsx              # Root layout
├── lib/
│   ├── auth.ts                 # Authentication utilities
│   ├── csv-parser.ts           # CSV parsing with PapaParse
│   ├── db.ts                   # Prisma client singleton
│   ├── rules-engine.ts         # Rules evaluation engine
│   ├── utils.ts                # Helper functions
│   └── validations.ts          # Zod schemas
├── middleware.ts               # Route protection
prisma/
├── schema.prisma               # Database schema
└── seed.ts                     # Initial data seed
```

## CSV Import Format

The CSV importer supports common bank export formats. Expected columns:

| Column | Required | Description |
|--------|----------|-------------|
| Date | Yes | Transaction date (flexible parsing) |
| Description | Yes | Transaction description |
| Amount | Yes | Transaction amount (negative = expense) |
| Category | No | Pre-assigned category |
| Account | No | Account name |

Example CSV:
```csv
Date,Description,Amount
2024-01-15,AMAZON MARKETPLACE,-49.99
2024-01-14,PAYROLL DEPOSIT,2500.00
2024-01-13,STARBUCKS STORE #123,-5.75
```

## Deployment to Vercel

### 1. Push to GitHub

```bash
git add .
git commit -m "Initial commit"
git push origin main
```

### 2. Connect to Vercel

1. Import project at [vercel.com/new](https://vercel.com/new)
2. Select your repository
3. Configure environment variables:
   - `DATABASE_URL` - Your Postgres connection string (Neon, Supabase, etc.)
   - `SESSION_SECRET` - Strong random string
   - `NEXT_PUBLIC_APP_URL` - Your production URL

### 3. Set Up Database

For Neon:
```bash
# Install Neon CLI
npm install -g neonctl

# Create project
neonctl projects create --name personal-finance

# Get connection string
neonctl connection-string
```

For Supabase:
1. Create project at [supabase.com](https://supabase.com)
2. Go to Settings → Database → Connection string
3. Use the "Transaction pooler" URI for `DATABASE_URL`

### 4. Run Migrations

```bash
# From local machine with DATABASE_URL pointing to production
npx prisma migrate deploy
```

### 5. Seed Production User

```bash
SEED_EMAIL="your@email.com" SEED_PASSWORD="strong-password" npx tsx prisma/seed.ts
```

## Security Features

- **Password Hashing**: Argon2id with 64 MiB memory, 3 iterations, 4 parallelism
- **Session Management**: Cryptographically secure random tokens, 7-day expiry with auto-extension
- **Rate Limiting**: 5 login attempts per 15 minutes per IP address
- **Cookie Security**: HttpOnly, Secure (production), SameSite=Lax
- **Input Validation**: Zod schemas on all API endpoints
- **Route Protection**: Middleware blocks unauthenticated access

## Rules Engine

Create rules to automatically categorize transactions:

### Condition Types
- `description_contains` - Match text in description
- `description_regex` - Match regex pattern
- `amount_range` - Match amount within range
- `direction` - Match income or expense
- `category_is_null` - Match uncategorized transactions
- `merchant_is_null` - Match transactions without merchant

### Action Types
- `set_category` - Assign a category
- `set_merchant` - Assign a merchant

Rules run automatically on CSV import and can be re-run on existing transactions.

## License

MIT

---

Built with ❤️ as a portfolio project demonstrating full-stack TypeScript development.
