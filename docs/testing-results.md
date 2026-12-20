# StayDesk — Testing & Audit Results

**Environment Verified:** MariaDB `13.1.2-MariaDB` (`utf8mb4` / `utf8mb4_unicode_ci`, InnoDB) on Windows 11, Node.js `v20.18.0`.

---

## 1. Automated Integration Test Suite (`npm test`)

**Target Database:** `staydesk_test` (strictly isolated from working `staydesk` database; safety guard requires `_test` suffix).  
**File:** [integration.test.js](file:///C:/Users/Dell/Desktop/dbms_mini/backend/tests/integration.test.js)  
**Latest Result (post-audit fixes):** **24 / 24 passed, 0 failed, 0 skipped** (`duration_ms: 5835.33ms`)

| # | Test Case | Status | Duration |
|---|---|---|---|
| 01 | Health endpoint confirms MariaDB connectivity | PASS | 95.9 ms |
| 02 | Rejects unauthorized access to protected routes (`401`) | PASS | 11.4 ms |
| 03 | Rejects wrong password (`401 INVALID_CREDENTIALS`) | PASS | 148.8 ms |
| 04 | Successful login for `ADMIN` and `RECEPTIONIST` | PASS | 184.9 ms |
| 05 | Dashboard handles empty hotel with zero rooms safely | PASS | 32.8 ms |
| 06 | Enforces backend RBAC (`403` for `RECEPTIONIST` on admin routes) | PASS | 16.2 ms |
| 07 | Admin creates room categories and rooms | PASS | 86.4 ms |
| 08 | Rejects duplicate room number (`409 DUPLICATE_ROOM_NUMBER`) | PASS | 12.9 ms |
| 09 | Allows deleting an unused room | PASS | 10.8 ms |
| 10 | Registers guests, rejects invalid required fields, supports search | PASS | 37.1 ms |
| 11 | Creates a valid reservation via `sp_create_reservation` | PASS | 17.5 ms |
| 12 | Rejects overlapping reservation on same room (`409`) | PASS | 8.0 ms |
| 13 | Allows consecutive non-overlapping reservation (`check_out == next check_in`) | PASS | 15.0 ms |
| 14 | Prevents double-booking under **two simultaneous concurrent requests** (`[201, 409]`) | PASS | 30.3 ms |
| 15 | Rejects invalid date range, capacity exceeded, and maintenance room | PASS | 31.4 ms |
| 16 | Modifies a `Reserved` booking and cancels another booking cleanly | PASS | 40.8 ms |
| 17 | Rejects payment against a cancelled reservation | PASS | 9.8 ms |
| 18 | Rejects invalid checkout status before check-in | PASS | 5.7 ms |
| 19 | Performs valid check-in and rejects duplicate/early check-in | PASS | 125.9 ms |
| 20 | Handles partial payment, rejects negative payment and overpayment | PASS | 142.6 ms |
| 21 | Atomic checkout generates invoice, marks room `Dirty`, prevents duplicate invoice | PASS | 58.2 ms |
| 22 | Audit trigger recorded `INSERT` and `UPDATE` status transitions automatically | PASS | 11.4 ms |
| 23 | Prevents deleting rooms and guests with booking history (`409`) | PASS | 14.9 ms |
| 24 | Admin reports return accurate SQL aggregates with date filters | PASS | 35.0 ms |

---

## 2. Live Database Integrity Audit (`staydesk`)

| Check | Result |
|---|---|
| Storage engine & charset | All 8 base tables: `InnoDB`, `utf8mb4_unicode_ci` |
| Row counts (live snapshot) | `users`: 2, `room_types`: 4, `rooms`: 31 (30 seeded + 1 manually added), `guests`: 25, `bookings`: 56, `payments`: 50, `invoices`: 31, `booking_audit`: 56 |
| Views verified | `v_booking_details` (56 rows), `v_booking_payment_summary` (56 rows), `v_room_status_overview` (31 rows) |
| Triggers verified | `trg_bookings_after_insert`, `trg_bookings_after_update`, `trg_payments_before_insert` |
| Stored procedures verified | `sp_create_reservation`, `sp_checkout_booking`, `sp_monthly_revenue_report` (re-applied after sargability fix) |
| Constraints verified | 8 PK, 9 FK, 5 UNIQUE, 13 CHECK (35 total constraints) |
| Overlapping active bookings | **0** |
| Overpaid bookings (`paid > total_charge`) | **0** |
| Rooms with > 1 simultaneous `Checked In` | **0** |
| Payments on `Cancelled` bookings | **0** |
| Invoice amount mismatches | **0** |
| `database/queries.sql` live execution (rolled back) | **25 / 25 executable statements passed, 0 failed** (including 3 `EXPLAIN` queries) |

---

## 3. Audit Fixes Applied

1. **Sargable date filters (Query Optimization — CO3):**
   - `DATE(payment_date)` predicates in `sp_monthly_revenue_report` ([procedures.sql](file:///C:/Users/Dell/Desktop/dbms_mini/database/procedures.sql)), [reportController.js](file:///C:/Users/Dell/Desktop/dbms_mini/backend/src/controllers/reportController.js), [dashboardController.js](file:///C:/Users/Dell/Desktop/dbms_mini/backend/src/controllers/dashboardController.js), and [paymentController.js](file:///C:/Users/Dell/Desktop/dbms_mini/backend/src/controllers/paymentController.js) were rewritten as half-open timestamp ranges so `idx_payments_date_method` appears in `possible_keys` instead of `NULL`.
2. **Room archival UI toggle (CO5):**
   - Added the **Active room** checkbox in the Edit Room modal and the **Show archived** filter in [RoomsPage.tsx](file:///C:/Users/Dell/Desktop/dbms_mini/frontend/src/pages/RoomsPage.tsx) so rooms with booking history can be archived directly from the UI.
3. **In-house room reassignment safety (CO5):**
   - Updated `updateBooking` in [bookingController.js](file:///C:/Users/Dell/Desktop/dbms_mini/backend/src/controllers/bookingController.js) to reject moving a `Checked In` guest into a `Dirty` room.
4. **Payments filter reset (CO5):**
   - Added a **Reset** button to active filters in [PaymentsPage.tsx](file:///C:/Users/Dell/Desktop/dbms_mini/frontend/src/pages/PaymentsPage.tsx).

---

## 4. Build & Live Server Verification

- `npm --prefix frontend run build` (`tsc && vite build`): **Passed** (2014 modules, 0 errors, post-audit rebuild).
- `GET http://localhost:5000/api/health`: `200 OK`, connected to `staydesk` (`13.1.2-MariaDB`).
- `GET http://localhost:5173`: `200 OK`.
- Full `EXPLAIN` plan table documented in [database-design.md](file:///C:/Users/Dell/Desktop/dbms_mini/docs/database-design.md) §5.1.
