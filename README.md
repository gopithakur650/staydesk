# StayDesk — Hotel Property Management System

A database-driven Hotel Management System built with **React + TypeScript + Vite**, **Node.js + Express**, and **MariaDB** for a 3rd-semester B.Tech CSE DBMS mini-project.

## Project Structure

```text
staydesk/
├── frontend/                  # React + TypeScript + Vite + Tailwind + Recharts
│   └── src/
│       ├── components/        # Reusable UI primitives & StayDesk wordmark
│       ├── layouts/           # Responsive sidebar + header shell
│       ├── pages/             # Login, Overview, Rooms, Guests, Reservations, Front Desk, Payments, Invoice, Reports, Settings
│       ├── hooks/             # AuthContext session management
│       ├── services/          # Fetch API client with JWT & error mapping
│       ├── types/             # TypeScript interfaces
│       ├── utils/             # INR formatting, dates, CSV export
│       └── styles/            # Global dark tokens & print-invoice CSS
├── backend/                   # Express REST API (MariaDB connector)
│   ├── src/
│   │   ├── config/            # Environment & MariaDB connection pool
│   │   ├── controllers/       # Explicit parameterized SQL & transactions
│   │   ├── middleware/        # JWT auth, RBAC, validation, error handler
│   │   ├── routes/            # REST API route map
│   │   ├── validators/        # express-validator rules
│   │   ├── utils/             # Error translator & date helpers
│   │   └── scripts/seed.js    # Idempotent MariaDB seeder & SQL generator
│   └── tests/
│       └── integration.test.js # Automated integration suite (isolated staydesk_test DB)
├── database/
│   ├── schema.sql             # 8 normalized 3NF InnoDB tables + constraints + indexes
│   ├── views.sql              # v_booking_details, v_booking_payment_summary, v_room_status_overview
│   ├── triggers.sql           # Audit triggers + cancelled-payment guard trigger
│   ├── procedures.sql         # sp_create_reservation, sp_checkout_booking, sp_monthly_revenue_report
│   ├── seed.sql               # Relative-date sample data (generated via bcrypt)
│   ├── queries.sql            # 22 rubric SQL queries + 3 EXPLAIN plans
│   └── tests.sql              # SQL integrity & EXPLAIN verification script
└── docs/
    ├── database-design.md     # CO1 requirements, CO2 Mermaid ER diagram, CO4 1NF–3NF & data dictionary
    ├── api-documentation.md   # REST endpoints, roles, status codes
    ├── rubric-mapping.md      # CO1–CO5 rubric mapping
    └── testing-results.md     # Test execution log
```

---

## Windows 11 Local Setup

### Prerequisites
- **Node.js** 18+ (tested with v20.18.0)
- **MariaDB** 10.6+ / 11+ / 13+ installed and running on `localhost:3306`

### 1. Create Databases and Dedicated App User
Open PowerShell and log into MariaDB as `root` (replace the binary path if your MariaDB version differs):

```powershell
& "C:\Program Files\MariaDB 13.1\bin\mariadb.exe" -u root -p
```

Inside the MariaDB prompt, run (choose your own strong password):

```sql
CREATE DATABASE IF NOT EXISTS staydesk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS staydesk_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'staydesk_app'@'localhost' IDENTIFIED BY 'ChooseAStrongPassword!';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, EXECUTE, TRIGGER, CREATE VIEW, SHOW VIEW
  ON staydesk.* TO 'staydesk_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, INDEX, REFERENCES, EXECUTE, TRIGGER, CREATE VIEW, SHOW VIEW
  ON staydesk_test.* TO 'staydesk_app'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

### 2. Import Schema, Views, Triggers, Procedures, and Seed Data

```powershell
$maria = "C:\Program Files\MariaDB 13.1\bin\mariadb.exe"
Get-Content database/schema.sql     | & $maria -u staydesk_app -p staydesk
Get-Content database/views.sql      | & $maria -u staydesk_app -p staydesk
Get-Content database/triggers.sql   | & $maria -u staydesk_app -p staydesk
Get-Content database/procedures.sql | & $maria -u staydesk_app -p staydesk
Get-Content database/seed.sql       | & $maria -u staydesk_app -p staydesk
```

*(Alternatively, after configuring `.env`, you can run `npm run seed` instead of importing `seed.sql`.)*

### 3. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and fill in your credentials:

```powershell
Copy-Item .env.example .env
```

Update `DB_USER`, `DB_PASSWORD`, and generate a strong `JWT_SECRET`. Never commit `.env` to Git.

### 4. Install Dependencies (if cloning fresh)
```powershell
npm run install:all
```

### 5. Run Backend + Frontend Together
```powershell
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api`
- Health check: `http://localhost:5000/api/health`

Individual commands:
- Backend only: `npm run dev:backend`
- Frontend only: `npm run dev:frontend`
- Production build: `npm run build`

### 6. Demo Credentials (Development Only)
| Role | Email | Password |
|---|---|---|
| `ADMIN` | `admin@staydesk.local` | `Admin@1234` |
| `RECEPTIONIST` | `reception@staydesk.local` | `Desk@1234` |

### 7. Run Automated Integration Tests
Tests use **`staydesk_test`** exclusively and never touch your working `staydesk` database:

```powershell
npm test
```

### 8. Verify SQL Queries & `EXPLAIN` Plans
```powershell
Get-Content database/tests.sql | & "C:\Program Files\MariaDB 13.1\bin\mariadb.exe" -u staydesk_app -p staydesk
```

---

## Deploying on Vercel (Services Preset)

The root [vercel.json](file:///C:/Users/Dell/Desktop/dbms_mini/vercel.json) configures StayDesk as a single **Vercel Services** project:
- **`frontend`** (`frontend/`, Vite) served at `/` with React SPA fallback in [frontend/vercel.json](file:///C:/Users/Dell/Desktop/dbms_mini/frontend/vercel.json).
- **`backend`** (`backend/`, Express, entrypoint `src/app.js`) served at `/api` and `/api/*`.
- Production API requests use relative **`/api`** URLs (zero hardcoded localhost URLs).

### Cloud MariaDB Preparation
Because Vercel Functions cannot connect to `localhost:3306`, provision an external cloud MariaDB instance (e.g., MariaDB SkySQL, Aiven for MySQL/MariaDB, Railway MariaDB) and import in order:
1. `database/schema.sql`
2. `database/views.sql`
3. `database/triggers.sql`
4. `database/procedures.sql`
5. `database/seed.sql` *(optional demo data)*

### Required Vercel Environment Variables
Add these in **Vercel Project → Settings → Environment Variables** (`Production` and `Preview`):

| Variable | Value / Example | Required |
|---|---|---|
| `DB_HOST` | `your-cloud-mariadb-host` | Yes |
| `DB_PORT` | `3306` *(or provider port)* | Yes |
| `DB_USER` | `staydesk_app` | Yes |
| `DB_PASSWORD` | Strong cloud DB password | Yes |
| `DB_NAME` | `staydesk` | Yes |
| `DB_SSL` | `true` *(uses zero-config verified TLS when no custom CA is set)* | Yes (cloud DBs) |
| `DB_SSL_CA` | Provider CA PEM (newlines escaped as `\n`; enforces strict CA verification) | If required by provider |
| `DB_CONNECTION_LIMIT` | `3` *(keeps serverless pool small)* | Optional (defaults to `3` on Vercel) |
| `DB_CONNECT_TIMEOUT` | `15000` *(ms)* | Optional (defaults to `15000` on Vercel) |
| `DB_ACQUIRE_TIMEOUT` | `20000` *(ms)* | Optional (defaults to `20000` on Vercel) |
| `DB_TIMEZONE` | `+05:30` | Optional |
| `JWT_SECRET` | Cryptographically random 32+ char secret | Yes |
| `JWT_EXPIRES_IN` | `12h` | Optional |
| `NODE_ENV` | `production` | Yes |
| `FRONTEND_ORIGIN` | `https://your-project.vercel.app` | Optional (same-origin allowed) |
| `REQUIRE_FULL_PAYMENT_AT_CHECKOUT` | `false` *(or `true`)* | Optional |

*(Do **not** set `VITE_API_BASE_URL` unless hosting the API on a separate domain; leaving it unset uses relative `/api`.)*

---

## Troubleshooting

- **`Access denied for user`**: Confirm `DB_USER` and `DB_PASSWORD` in `.env` match the MariaDB user you created, and confirm `FLUSH PRIVILEGES;` was executed.
- **`Can't connect to server on 127.0.0.1`**: Open Windows Services (`services.msc`) and start the **MariaDB** service.
- **API returns `503 DATABASE_UNAVAILABLE`**: Check `http://localhost:5000/api/health` to verify the exact connection status.
- **Duplicate invoice or room conflict errors**: Expected behavior! MariaDB enforces `UNIQUE(booking_id)` on `invoices` and `SELECT ... FOR UPDATE` overlap guards in `sp_create_reservation`.
