# StayDesk — Database & System Design Documentation (CO1, CO2, CO4)

## 1. Requirement Analysis (CO1)

### 1.1 Problem Statement
Small and mid-sized hotels often rely on spreadsheets, paper registers, or disconnected billing notes to track room availability, guest check-ins, and partial payments. This leads to:
- **Double-booking conflicts** caused by simultaneous reservations or overlapping date math.
- **Data redundancy and update anomalies** when guest details or room prices are repeatedly typed into booking logs.
- **Inaccurate billing** when room rates change retroactively and overwrite historical stay totals.
- **Poor auditability** with no record of who altered reservation statuses or received payments.

**StayDesk** solves these problems with a centralized, 3NF-normalized MariaDB database connected to an Express REST API and a React + TypeScript management console.

### 1.2 Functional Requirements
| ID | Requirement | Module |
|---|---|---|
| FR-01 | Authenticate staff via email/password using bcrypt hashing and JWT sessions. | Authentication |
| FR-02 | Enforce role-based authorization (`ADMIN` vs `RECEPTIONIST`) in the backend API. | Authorization |
| FR-03 | Manage room categories (capacity, nightly base price) and individual rooms with independent operational status (`Clean`, `Dirty`, `Maintenance`). | Rooms |
| FR-04 | Register, search, edit, and view guest profiles along with completed stays and booking history. | Guests |
| FR-05 | Search real-time room availability using exclusive check-out dates and prevent double-booking inside a row-locked transaction (`SELECT ... FOR UPDATE`). | Reservations |
| FR-06 | Modify eligible reservations, cancel bookings, and enforce valid lifecycle status transitions (`Reserved → Checked In → Checked Out` or `Reserved → Cancelled`). | Reservations / Front Desk |
| FR-07 | Perform atomic check-out that computes final charges, creates a unique invoice, updates booking status, and flags the room `Dirty`. | Front Desk / Invoices |
| FR-08 | Record full or partial manual payments (`Cash`, `Card`, `UPI`, `Bank Transfer`) while blocking overpayment, negative amounts, and payments on cancelled bookings. | Payments |
| FR-09 | Generate live SQL-aggregated dashboard KPIs and date-filtered analytical reports with CSV export. | Dashboard / Reports |
| FR-10 | Prevent deletion of referenced records (rooms, guests, room categories) using foreign keys (`ON DELETE RESTRICT`). | Integrity |

### 1.3 Non-Functional Requirements
- **Data Integrity:** InnoDB engine, foreign keys, `UNIQUE`, `NOT NULL`, and `CHECK` constraints enforced at the DBMS layer.
- **Concurrency Safety:** Pessimistic row-level locking (`SELECT ... FOR UPDATE`) for booking creation, modification, check-in, checkout, and payment recording.
- **Security:** Parameterized SQL queries throughout (SQL injection protection), bcrypt password hashing (cost factor 10), Helmet security headers, centralized error handling hiding internal SQL stack traces.
- **Performance:** Composite indexes tuned for overlap checks, status/date filters, guest search, and payment lookups; zero `SELECT *` in production API queries; avoids N+1 loops.
- **Usability & Portability:** Runs smoothly on Windows 11 with 8 GB RAM without Docker; responsive monochromatic UI on desktop, tablet, and mobile.
- **Maintainability:** Clear separation of SQL scripts, Express MVC backend, React TypeScript frontend, and isolated automated integration tests (`staydesk_test`).

### 1.4 Scope & Limitations
- Covers a single hotel property's front-office, inventory, guest directory, manual billing, and analytics workflows.
- Payments are **manual records only** (no live payment gateway integration).
- Fictional guest data is used for academic demonstration; no government ID documents or PII are collected.

---

## 2. Conceptual Design — ER Diagram (CO2)

Editable Mermaid ER diagram matching the exact MariaDB implementation (`database/schema.sql`):

```mermaid
erDiagram
    USERS {
        int user_id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        enum role
        boolean is_active
        timestamp created_at
    }

    GUESTS {
        int guest_id PK
        varchar full_name
        varchar phone
        varchar email
        varchar address
        timestamp created_at
    }

    ROOM_TYPES {
        int type_id PK
        varchar type_name UK
        tinyint capacity
        decimal base_price
        varchar description
    }

    ROOMS {
        int room_id PK
        varchar room_number UK
        int type_id FK
        smallint floor
        enum operational_status
        boolean is_active
    }

    BOOKINGS {
        int booking_id PK
        int guest_id FK
        int room_id FK
        int created_by FK
        date check_in
        date check_out
        tinyint guest_count
        decimal nightly_rate
        enum booking_status
        varchar notes
        datetime actual_check_in
        datetime actual_check_out
        timestamp created_at
        timestamp updated_at
    }

    PAYMENTS {
        int payment_id PK
        int booking_id FK
        int recorded_by FK
        decimal amount
        enum payment_method
        varchar reference_note
        timestamp payment_date
    }

    INVOICES {
        int invoice_id PK
        int booking_id FK, UK
        varchar invoice_number UK
        decimal finalized_amount
        int generated_by FK
        timestamp generated_at
    }

    BOOKING_AUDIT {
        int audit_id PK
        int booking_id FK
        enum action_type
        varchar old_status
        varchar new_status
        int old_room_id
        int new_room_id
        date old_check_in
        date new_check_in
        date old_check_out
        date new_check_out
        timestamp changed_at
    }

    ROOM_TYPES ||--o{ ROOMS : "categorizes (1:N)"
    GUESTS ||--o{ BOOKINGS : "makes (1:N)"
    ROOMS ||--o{ BOOKINGS : "assigned_to (1:N)"
    USERS ||--o{ BOOKINGS : "creates (1:N)"
    BOOKINGS ||--o{ PAYMENTS : "settled_by (1:N)"
    USERS ||--o{ PAYMENTS : "records (1:N)"
    BOOKINGS ||--o| INVOICES : "finalized_as (1:0..1)"
    USERS ||--o{ INVOICES : "generates (1:N)"
    BOOKINGS ||--o{ BOOKING_AUDIT : "logged_in (1:N)"
```

### Cardinality Justification
- **`room_types` (1) → `rooms` (N):** Each category applies to many physical rooms; each room belongs to exactly one category.
- **`guests` (1) → `bookings` (N):** A guest can make multiple reservations over time; every booking belongs to one primary guest.
- **`rooms` (1) → `bookings` (N):** A room hosts many bookings over time (non-overlapping for active statuses).
- **`bookings` (1) → `payments` (N):** Supports partial/split payments (e.g., advance UPI + balance Card).
- **`bookings` (1) → `invoices` (0..1):** Enforced via `UNIQUE(booking_id)`; a booking has no invoice while reserved/cancelled and exactly one finalized invoice upon checkout.
- **`bookings` (1) → `booking_audit` (N):** Trigger-maintained history of status, room, and date transitions.

---

## 3. Normalization Process (CO4)

### 3.1 Unnormalized Relation (UNF)
Suppose a hotel tracks everything inside one spreadsheet-style table:

```text
HOTEL_REGISTER(
    booking_id, guest_name, guest_phone, guest_email, guest_address,
    room_number, floor, room_type, capacity, base_price,
    check_in, check_out, agreed_rate, booking_status,
    staff_name, staff_email, staff_role,
    payments_list [{amount, method, date}],   <-- repeating group!
    invoice_number, finalized_amount
)
```

**Anomalies in UNF:**
- **Insertion anomaly:** Cannot add a new room category or staff member before a booking exists.
- **Update anomaly:** Changing a guest's phone number or a room category's base price requires updating dozens of booking rows; missing one creates inconsistency.
- **Deletion anomaly:** Deleting the only booking for a guest erases the guest's contact record.
- **Repeating groups:** Multiple payments packed into a single row violate atomicity.

### 3.2 First Normal Form (1NF)
Remove repeating groups by separating payments into individual rows so every attribute holds an atomic value:

```text
BOOKING_PAYMENT_FLAT(
    booking_id, payment_id,
    guest_id, guest_name, guest_phone, guest_email, guest_address,
    room_id, room_number, floor, type_id, type_name, capacity, base_price,
    check_in, check_out, agreed_rate, booking_status,
    staff_id, staff_name, staff_email, staff_role,
    payment_amount, payment_method, payment_date,
    invoice_id, invoice_number, finalized_amount
)
```
- **Composite Candidate Key:** `(booking_id, payment_id)` (assuming a payment exists).
- Still suffers from **partial dependencies** (most columns depend only on `booking_id`, not `payment_id`).

### 3.3 Second Normal Form (2NF)
Remove all partial dependencies on the composite key `(booking_id, payment_id)`:

- `payments(payment_id PK, booking_id FK, recorded_by FK, amount, payment_method, reference_note, payment_date)` — depends solely on `payment_id`.
- `booking_details(booking_id PK, guest_id, guest_name, guest_phone, guest_email, guest_address, room_id, room_number, floor, type_id, type_name, capacity, base_price, created_by, staff_name, staff_email, staff_role, check_in, check_out, nightly_rate, booking_status, ...)` — depends solely on `booking_id`.
- `invoices(invoice_id PK, booking_id FK UK, invoice_number UK, finalized_amount, generated_by FK, generated_at)` — separated because it is 1:0..1 on checkout.

### 3.4 Third Normal Form (3NF)
Identify and remove all **transitive dependencies** (non-key → non-key):

1. In `booking_details`:
   - `booking_id → guest_id → {full_name, phone, email, address}` → Extract **`guests`**.
   - `booking_id → created_by → {full_name, email, password_hash, role, is_active}` → Extract **`users`**.
   - `booking_id → room_id → {room_number, floor, type_id, operational_status, is_active}` → Extract **`rooms`**.
2. In `rooms`:
   - `room_id → type_id → {type_name, capacity, base_price, description}` → Extract **`room_types`**.
3. Why **`bookings.nightly_rate`** stays in `bookings`:
   - `nightly_rate` is a *point-in-time contractual snapshot* of the rate agreed for **that specific booking** (`booking_id → nightly_rate`). It is **not** functionally dependent on `room_id` or `type_id` because changing `room_types.base_price` later must **never** alter historical booking totals or invoices.
4. Why **occupancy** is NOT stored in `rooms`:
   - Storing `is_occupied` would create redundancy with `bookings.booking_status = 'Checked In'`. Instead, occupancy is computed dynamically in `v_room_status_overview`.
5. Why **`booking_audit`** is separate:
   - History rows depend on `audit_id`, populated strictly by triggers on `bookings`.

### 3.5 Functional Dependencies & Candidate Keys Summary
| Table | Candidate Key(s) | Primary Key | Key Functional Dependencies |
|---|---|---|---|
| `users` | `user_id`, `email` | `user_id` | `user_id → full_name, email, password_hash, role, is_active, created_at` |
| `guests` | `guest_id` | `guest_id` | `guest_id → full_name, phone, email, address, created_at` |
| `room_types` | `type_id`, `type_name` | `type_id` | `type_id → type_name, capacity, base_price, description` |
| `rooms` | `room_id`, `room_number` | `room_id` | `room_id → room_number, type_id, floor, operational_status, is_active` |
| `bookings` | `booking_id` | `booking_id` | `booking_id → guest_id, room_id, created_by, check_in, check_out, guest_count, nightly_rate, booking_status, ...` |
| `payments` | `payment_id` | `payment_id` | `payment_id → booking_id, recorded_by, amount, payment_method, reference_note, payment_date` |
| `invoices` | `invoice_id`, `booking_id`, `invoice_number` | `invoice_id` | `invoice_id → booking_id, invoice_number, finalized_amount, generated_by, generated_at` |
| `booking_audit` | `audit_id` | `audit_id` | `audit_id → booking_id, action_type, old_*, new_*, changed_at` |

---

## 4. Data Dictionary

### Table: `users`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `user_id` | `INT UNSIGNED` | PK, AUTO_INCREMENT | Staff identifier |
| `full_name` | `VARCHAR(100)` | NOT NULL, CHECK length >= 2 | Staff full name |
| `email` | `VARCHAR(150)` | NOT NULL, UNIQUE, CHECK format | Login email |
| `password_hash` | `VARCHAR(255)` | NOT NULL | bcrypt hash (cost 10) |
| `role` | `ENUM('ADMIN','RECEPTIONIST')` | NOT NULL, DEFAULT `'RECEPTIONIST'` | Backend RBAC role |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | Soft disable flag |
| `created_at` | `TIMESTAMP` | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Account creation time |

### Table: `guests`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `guest_id` | `INT UNSIGNED` | PK, AUTO_INCREMENT | Guest identifier |
| `full_name` | `VARCHAR(100)` | NOT NULL, INDEX | Searchable name |
| `phone` | `VARCHAR(20)` | NOT NULL, INDEX, CHECK length >= 7 | Primary contact |
| `email` | `VARCHAR(150)` | NULL, INDEX | Optional contact email |
| `address` | `VARCHAR(255)` | NULL | City/address |
| `created_at` | `TIMESTAMP` | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Registration date |

### Table: `room_types`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `type_id` | `INT UNSIGNED` | PK, AUTO_INCREMENT | Category ID |
| `type_name` | `VARCHAR(50)` | NOT NULL, UNIQUE | Standard, Deluxe, Executive, Suite |
| `capacity` | `TINYINT UNSIGNED` | NOT NULL, CHECK `> 0` | Max guests |
| `base_price` | `DECIMAL(10,2)` | NOT NULL, CHECK `> 0` | Current nightly price (INR) |
| `description` | `VARCHAR(255)` | NULL | Category overview |

### Table: `rooms`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `room_id` | `INT UNSIGNED` | PK, AUTO_INCREMENT | Room identifier |
| `room_number` | `VARCHAR(10)` | NOT NULL, UNIQUE | Door number (e.g., 101) |
| `type_id` | `INT UNSIGNED` | NOT NULL, FK → `room_types` (RESTRICT) | Room category |
| `floor` | `SMALLINT` | NOT NULL, DEFAULT 1, CHECK `>= 0` | Building floor |
| `operational_status` | `ENUM('Clean','Dirty','Maintenance')` | NOT NULL, DEFAULT `'Clean'` | Housekeeping state |
| `is_active` | `BOOLEAN` | NOT NULL, DEFAULT `TRUE` | Archival toggle |

### Table: `bookings`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `booking_id` | `INT UNSIGNED` | PK, AUTO_INCREMENT | Reservation ID |
| `guest_id` | `INT UNSIGNED` | NOT NULL, FK → `guests` (RESTRICT) | Primary guest |
| `room_id` | `INT UNSIGNED` | NOT NULL, FK → `rooms` (RESTRICT) | Assigned room |
| `created_by` | `INT UNSIGNED` | NOT NULL, FK → `users` (RESTRICT) | Staff creator |
| `check_in` | `DATE` | NOT NULL | Inclusive start date |
| `check_out` | `DATE` | NOT NULL, CHECK `check_out > check_in` | Exclusive end date |
| `guest_count` | `TINYINT UNSIGNED` | NOT NULL, CHECK `> 0` | Party size |
| `nightly_rate` | `DECIMAL(10,2)` | NOT NULL, CHECK `> 0` | Snapshot agreed rate |
| `booking_status` | `ENUM('Reserved','Checked In','Checked Out','Cancelled')` | NOT NULL, DEFAULT `'Reserved'` | Lifecycle state |
| `notes` | `VARCHAR(255)` | NULL | Optional staff notes |
| `actual_check_in` | `DATETIME` | NULL | Timestamp on check-in |
| `actual_check_out` | `DATETIME` | NULL | Timestamp on check-out |
| `created_at` | `TIMESTAMP` | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Created timestamp |
| `updated_at` | `TIMESTAMP` | NOT NULL, ON UPDATE CURRENT_TIMESTAMP | Modified timestamp |

### Table: `payments`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `payment_id` | `INT UNSIGNED` | PK, AUTO_INCREMENT | Payment receipt ID |
| `booking_id` | `INT UNSIGNED` | NOT NULL, FK → `bookings` (RESTRICT) | Associated stay |
| `recorded_by` | `INT UNSIGNED` | NOT NULL, FK → `users` (RESTRICT) | Receiving staff |
| `amount` | `DECIMAL(10,2)` | NOT NULL, CHECK `> 0` | INR amount paid |
| `payment_method` | `ENUM('Cash','Card','UPI','Bank Transfer')` | NOT NULL | Manual method |
| `reference_note` | `VARCHAR(100)` | NULL | UTR / receipt ref |
| `payment_date` | `TIMESTAMP` | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Payment timestamp |

### Table: `invoices`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `invoice_id` | `INT UNSIGNED` | PK, AUTO_INCREMENT | Invoice PK |
| `booking_id` | `INT UNSIGNED` | NOT NULL, UNIQUE, FK → `bookings` (RESTRICT) | Strictly 1:1 per stay |
| `invoice_number` | `VARCHAR(30)` | NOT NULL, UNIQUE | Format `INV-YYYYMM-XXXXX` |
| `finalized_amount` | `DECIMAL(10,2)` | NOT NULL, CHECK `> 0` | Locked checkout total |
| `generated_by` | `INT UNSIGNED` | NOT NULL, FK → `users` (RESTRICT) | Staff user |
| `generated_at` | `TIMESTAMP` | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Issue timestamp |

### Table: `booking_audit`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `audit_id` | `INT UNSIGNED` | PK, AUTO_INCREMENT | Audit entry ID |
| `booking_id` | `INT UNSIGNED` | NOT NULL, FK → `bookings` (CASCADE) | Audited booking |
| `action_type` | `ENUM('INSERT','UPDATE')` | NOT NULL | Event type |
| `old_status` / `new_status` | `VARCHAR(20)` | NULL / NOT NULL | Status transition |
| `old_room_id` / `new_room_id` | `INT UNSIGNED` | NULL | Room reassignment |
| `old_check_in` / `new_check_in` | `DATE` | NULL | Date changes |
| `old_check_out` / `new_check_out` | `DATE` | NULL | Date changes |
| `changed_at` | `TIMESTAMP` | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Trigger timestamp |

---

## 5. Indexing & Query Optimization Rationale (CO3)

| Index | Table | Columns | Query Accelerated |
|---|---|---|---|
| `idx_bookings_room_dates` | `bookings` | `(room_id, booking_status, check_in, check_out)` | Covering index for double-booking overlap checks inside `sp_create_reservation` and `NOT EXISTS` availability searches. |
| `idx_bookings_status_dates` | `bookings` | `(booking_status, check_in, check_out)` | Front-desk arrivals/departures and dashboard trend filters. |
| `idx_bookings_guest` | `bookings` | `(guest_id, check_in)` | Guest booking history drawer and repeat-guest `HAVING` reports. |
| `idx_payments_booking` | `payments` | `(booking_id)` | Payment summary view aggregation and per-booking ledger lookups. |
| `idx_payments_date_method` | `payments` | `(payment_date, payment_method)` | Monthly revenue and payment method distribution reports. |
| `idx_guests_name`, `idx_guests_phone`, `idx_guests_email` | `guests` | Single-column B-tree indexes | Fast directory search by name/phone/email. |

To inspect the live MariaDB query plans, execute the `EXPLAIN` queries at the bottom of [queries.sql](file:///C:/Users/Dell/Desktop/dbms_mini/database/queries.sql) or [tests.sql](file:///C:/Users/Dell/Desktop/dbms_mini/database/tests.sql).

### 5.1 Captured Live `EXPLAIN` Query Plans (MariaDB 13.1.2, `staydesk`)

| # | Query Purpose | `type` | `possible_keys` | `key` Chosen | `rows` | `Extra` | Assessment |
|---|---|---|---|---|---|---|---|
| 1 | Overlap conflict check (`bookings`) | `range` | `idx_bookings_room_dates`, `idx_bookings_status_dates`, `idx_bookings_check_in`, `idx_bookings_check_out` | `idx_bookings_room_dates` | `2` | `Using where; Using index` | **Optimal** — covering composite index scan, never reads table heap. |
| 2 | Front-desk arrivals (`bookings ⋈ guests ⋈ rooms`) | `ref` / `eq_ref` / `eq_ref` | `idx_bookings_status_dates`, `PRIMARY`, `PRIMARY` | `idx_bookings_status_dates` / `PRIMARY` / `PRIMARY` | `4` / `1` / `1` | `Using index condition` | **Optimal** — constant-ref lookup on bookings + PK joins on guests & rooms. |
| 3 | Payment history by booking (`payments`) | `ref` | `idx_payments_booking` | `idx_payments_booking` | `1` | `Using where; Using filesort` | **Good** — index isolates booking's rows immediately; small per-booking filesort. |
| 4 | `NOT EXISTS` availability (`room_types ⋈ rooms` anti-join `bookings`) | `ALL` / `ALL` / `index` (`MATERIALIZED`) | `PRIMARY` / `idx_rooms_type_status` / `idx_bookings_room_dates` | `null` / `null` / `idx_bookings_room_dates` | `4` / `31` / `56` | Subquery: `Using where; Using index` | **Good** — MariaDB materializes the active-booking IDs using the covering index once instead of looping per room. |
| 5 | **Before optimization:** `sp_monthly_revenue_report` using `DATE(p.payment_date) BETWEEN ...` | `ALL` | **`NULL`** | `NULL` | `50` | `Using where; Using temporary; Using filesort` | **Non-sargable** — wrapping `payment_date` in `DATE()` prevented index eligibility. |
| 6 | **After optimization:** Half-open range `payment_date >= TIMESTAMP(...) AND payment_date < TIMESTAMP(...)` | `ALL` | **`idx_payments_date_method`** | `NULL` (expected at 50 rows) | `50` | `Using where; Using temporary; Using filesort` | **Sargable fixed** — index is now eligible and will range-scan automatically as payment volume grows. |

> **Audit Note on Referential Actions:** All 7 core business tables (`users`, `guests`, `room_types`, `rooms`, `bookings`, `payments`, `invoices`) use `ON DELETE RESTRICT` so historical stays and financial ledgers cannot be accidentally orphaned. Only `booking_audit` uses `ON DELETE CASCADE` because an audit record has no meaning without its parent booking (which itself cannot be deleted while payments or invoices exist).

> **Audit Note on `bookings.nightly_rate` and `invoices.finalized_amount`:** Both are intentional historical snapshots captured at booking creation and checkout respectively, ensuring subsequent edits to `room_types.base_price` never mutate past invoices.
