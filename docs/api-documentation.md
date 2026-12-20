# StayDesk — REST API Documentation

Base URL: `http://localhost:5000/api`  
Authentication: `Authorization: Bearer <JWT>` (required on all routes except `/health` and `/auth/login`).  
All responses follow a consistent envelope:

- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details"?: [...] } }`

---

## Health
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/health` | Public | Verifies live MariaDB pool connectivity (`200` connected, `503` unavailable). |

## Authentication
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/login` | Public | Validates email & bcrypt password hash; returns JWT + staff profile. |
| POST | `/auth/logout` | Authenticated | Explicit sign-out endpoint (client discards JWT). |
| GET | `/auth/me` | Authenticated | Returns active authenticated staff member from MariaDB. |

## Dashboard
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/dashboard` | Authenticated | Live room counts, occupancy %, today's arrivals/departures, month collected revenue, 6-month revenue trend, 14-day occupancy trend, upcoming arrivals/departures, recent reservations. |

## Rooms & Categories
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/room-types` | Authenticated | Lists room categories with active/total room counts. |
| POST | `/room-types` | ADMIN | Creates a room category. |
| PUT | `/room-types/:id` | ADMIN | Updates category details & future base price (preserves historical booking rates). |
| DELETE | `/room-types/:id` | ADMIN | Deletes unused category (`409` if referenced by rooms). |
| GET | `/rooms` | Authenticated | Lists rooms from `v_room_status_overview` with `search`, `type_id`, `operational_status`, `occupancy_status` filters. |
| GET | `/rooms/:id` | Authenticated | Room details plus last 15 bookings. |
| POST | `/rooms` | ADMIN | Creates a room (`409` on duplicate `room_number`). |
| PUT | `/rooms/:id` | ADMIN (all fields) / RECEPTIONIST (`operational_status` only) | Updates room details or housekeeping readiness. Blocks marking an occupied room as Maintenance. |
| DELETE | `/rooms/:id` | ADMIN | Deletes unused room (`409` if linked to booking history). |

## Guests
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/guests` | Authenticated | Searchable guest directory (`?search=`) with completed stays & total paid. |
| GET | `/guests/:id` | Authenticated | Guest profile and full booking history. |
| POST | `/guests` | Authenticated | Registers a new guest. |
| PUT | `/guests/:id` | Authenticated | Updates guest details. |
| DELETE | `/guests/:id` | Authenticated | Deletes unused guest (`409` if linked to bookings). |

## Reservations & Front Desk
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/bookings/availability` | Authenticated | Uses `NOT EXISTS` overlap SQL for `check_in`, `check_out`, `guest_count`, optional `type_id`, `exclude_booking_id`. |
| GET | `/bookings` | Authenticated | Filterable list (`status`, `search`, `date_from`, `date_to`, `scope`). |
| GET | `/bookings/:id` | Authenticated | Full booking details, payment ledger, and trigger-recorded audit log. |
| POST | `/bookings` | Authenticated | Calls stored procedure `sp_create_reservation` (`SELECT ... FOR UPDATE` row lock). |
| PUT | `/bookings/:id` | Authenticated | Modifies room/dates/guest count/notes inside a deadlock-safe row-locked transaction. |
| PATCH | `/bookings/:id/cancel` | Authenticated | Transitions `Reserved → Cancelled` inside a transaction. |
| POST | `/bookings/:id/check-in` | Authenticated | Verifies status, date window, room readiness (`Clean`), sets `Checked In` + `actual_check_in`. |
| POST | `/bookings/:id/check-out` | Authenticated | Calls `sp_checkout_booking` (atomic invoice generation + `Checked Out` + room `Dirty`). |
| GET | `/bookings/:id/payments` | Authenticated | Payment summary and receipts for a booking. |

## Payments & Invoices
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/payments` | Authenticated | Filterable payment history (`search`, `payment_method`, `date_from`, `date_to`). |
| POST | `/payments` | Authenticated | Row-locked transaction preventing overpayment, negative amounts, and cancelled-booking payments. |
| GET | `/invoices` | Authenticated | Lists all finalized invoices with live balance status. |
| GET | `/invoices/:id` | Authenticated | Invoice detail plus applied payment records. |

## Reports & Analytics (ADMIN only)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/reports/revenue` | ADMIN | Calls `sp_monthly_revenue_report`, distinguishes collected vs booked vs invoiced totals, payment methods, category breakdown, and outstanding balances (`?start_date=&end_date=`). |
| GET | `/reports/occupancy` | ADMIN | Current occupancy and room-nights sold vs available per category. |
| GET | `/reports/bookings` | ADMIN | Status distribution, monthly active vs cancelled counts, top categories, and repeat guests (`HAVING COUNT >= 2`). |

## Staff Management (ADMIN only)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/users` | ADMIN | Lists staff accounts (never exposes `password_hash`). |
| POST | `/users` | ADMIN | Creates new staff account with bcrypt password hash. |
| PUT | `/users/:id` | ADMIN | Updates role, name, password, or active flag (blocks self-deactivation). |
