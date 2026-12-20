# StayDesk — Testing Results

## Current Verification Status

> **Important:** Automated integration tests run exclusively against the isolated `staydesk_test` MariaDB database and have **not** been executed yet in this environment because local MariaDB credentials (`.env` with `DB_USER` / `DB_PASSWORD` for `staydesk` and `staydesk_test`) have not been configured yet. Do not treat unexecuted database tests as passed.

### Checks Executed & Passed
| Check | Command | Result |
|---|---|---|
| Backend dependency install | `npm install --prefix backend` | Passed (98 packages, 0 vulnerabilities) |
| Frontend dependency install | `npm install --prefix frontend` | Passed (177 packages) |
| Root dependency install | `npm install` | Passed (25 packages, 0 vulnerabilities) |
| SQL seed generator | `npm --prefix backend run generate-seed-sql` | Passed (`database/seed.sql` generated) |
| TypeScript & Vite production build | `npm --prefix frontend run build` | Passed (`tsc && vite build`, 2014 modules, 0 errors) |
| MariaDB server probe | `mariadb-admin ping -h 127.0.0.1 -P 3306` | Server reachable (MariaDB 13.1.2 listening on `127.0.0.1:3306`, access denied without credentials) |

### Automated Integration Test Suite (Pending Local DB Credentials)
File: [integration.test.js](file:///C:/Users/Dell/Desktop/dbms_mini/backend/tests/integration.test.js)

Covers 24 automated test cases (all required scenarios):
1. Health endpoint confirms MariaDB connectivity
2. Rejects unauthorized API access (`401`)
3. Rejects wrong password (`401 INVALID_CREDENTIALS`)
4. Successful login for `ADMIN` and `RECEPTIONIST`
5. Dashboard handles empty hotel with zero rooms safely (`occupancy_percentage = 0`)
6. Enforces backend RBAC (`403` for `RECEPTIONIST` on admin endpoints)
7. Admin creates room categories and rooms
8. Rejects duplicate room number (`409 DUPLICATE_ROOM_NUMBER`)
9. Allows deleting an unused room
10. Registers guests, rejects invalid fields (`400`), supports search
11. Creates a valid reservation via `sp_create_reservation`
12. Rejects overlapping reservation (`409`)
13. Allows consecutive non-overlapping reservation (`check_out == next check_in`)
14. Prevents double-booking under **two simultaneous concurrent requests** (`[201, 409]`)
15. Rejects invalid date range, capacity exceeded, and maintenance room
16. Modifies a `Reserved` booking and cancels another cleanly
17. Rejects payment against a cancelled reservation (API + trigger)
18. Rejects invalid checkout status before check-in
19. Performs valid check-in and rejects duplicate/early check-in
20. Handles partial payment, rejects negative payment and overpayment
21. Atomic checkout generates invoice, marks room `Dirty`, prevents duplicate invoice
22. Audit trigger records `INSERT` and `UPDATE` status transitions
23. Prevents deleting rooms and guests with booking history (`409`)
24. Admin reports return accurate SQL aggregates with date filters

### How to Execute
After configuring `.env` and creating `staydesk` and `staydesk_test` (see [README.md](file:///C:/Users/Dell/Desktop/dbms_mini/README.md)):

```powershell
npm test
```

Paste the actual `node --test` summary output here after running.
