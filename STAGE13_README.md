# StockFlow — combined Stage 1 and Stage 3

This update starts with your working Phase 9 source. It keeps the same Express,
React, MySQL, bcrypt/session login and visual theme. It adds:
- Sales invoices and purchase receipts with Print / Save PDF (browser print dialog).
- Admin-only entire-order cancellations and partial/full product returns.
- Stock reversal, retained original order history, recorded refund settlements, net balances and a reversal report.
- Admin-only company information, logo, invoice footer, low-stock threshold and payment reminder days.
- Password change for both roles, with bcrypt and session-version revocation.
- Live in-app stock and outstanding-payment alerts, unread count and per-user read state.
- Admin-only audit log with search, pagination and CSV of the current page.

No new npm dependencies are required. There is no external service, AI, payment
gateway or internet requirement once your existing packages are installed.

## Install into your existing project (Windows)

1. Stop both terminals. Back up the current project (including your private .env)
   and export the existing inventory_db through Workbench.
2. Use your working Inventory System connection. Open **stage13.sql** in a NEW SQL
   tab and execute that file once. Do NOT rerun Phase 7/8/9 SQL, and do not repeat
   an ALTER statement that already succeeded. MySQL DDL commits individually;
   if an error occurs, stop and share the exact message. Do not drop any tables.
3. Verify:

       USE inventory_db;
       SHOW TABLES;
       SHOW COLUMNS FROM inventory_orders;
       SHOW COLUMNS FROM inventory_order_items LIKE 'returned_quantity';
       SHOW COLUMNS FROM stock_movements LIKE 'movement_type';
       SELECT id, company_name, low_stock_limit, reminder_days FROM app_settings;

   Expect 15 tables (10 existing + 5 new), four new order columns,
   returned_quantity, expanded movement types and the singleton settings row.

4. Extract the ZIP, copy the files INSIDE its product-inventory-system folder into
   your original Desktop project folder and merge the frontend directory. Keep
   .env, .git and existing node_modules. No actual passwords are bundled.
   If you already installed Phase 9, do not execute its SQL again.
5. In the original root:

       node --env-file=.env server.js

   You should see "Invoices, returns, settings, notifications and audit tables ready!"
   and "Express server running at http://localhost:3000".
6. Second terminal:

       cd frontend
       npm run dev

   Open http://127.0.0.1:5173 and sign in with your existing account.
   Use the React frontend, not the legacy public HTML at port 3000.

If you are instead using a fresh project folder, copy your own .env and run
npm ci in the root and frontend while online once; reuse your working Phase 9
database and run stage13.sql.

## New routes and files (interview guide)

- returns.js: validates return quantities, credits, tax and refund; stores reversal
  detail, updates stock and order status within one SQL transaction.
- settings.js: validates settings and changes password securely.
- notifications.js: calculates live alerts and records each user's read keys.
- audit.js: successful app action logging; read-only search and pagination.
- orders.js: original order amounts remain intact, net outstanding formula and
  additional-payment validation are updated; returns exposed in details.
- server.js: mounts routes behind existing authenticated role checks; checks
  migration at startup; protects products with returnable order lines from deletion.
- frontend/src/pages/InvoicePage.jsx: stable document number, print styles.
- frontend/src/pages/OrderReturnForm.jsx: preview, reason, refund confirmation.
- frontend/src/pages/SettingsPage.jsx, NotificationsPage.jsx, AuditPage.jsx,
  ReturnsReport.jsx, Profile.jsx: separate easy-to-find pages.
- frontend/src/stage13.css: styling, including print-only invoice layout.

## Database additions

| Table | Purpose |
| --- | --- |
| order_returns | Each return/cancellation credit, tax, refund, reason and actor |
| order_return_items | Quantities returned from each original order item |
| app_settings | One business settings record |
| notification_reads | Read-state keys for each user |
| audit_logs | Successful app events, user, time, action and target |

Existing order headers gain order_status, returned_subtotal, returned_tax,
refunded_amount. Existing item lines gain returned_quantity. The migration
does not erase records; earlier completed orders start with no recorded returns.
No old action or alert history is invented.

## How the business logic works

New purchases increase stock; new sales reduce stock as before. An Admin can
open an order using its eye icon, then select Return / cancel order. Cancellation
is for an entire order without previous returns. After a partial return, return the
remaining items instead. A purchase reversal removes stock; a sale reversal puts
stock back. A deleted original product cannot be reversed. Products with outstanding
returnable history cannot be deleted; old already-deleted products are not recreated.

The server checks actual remaining quantities while locking the order and product rows.
All updates commit together or roll back together. Tax credit is calculated on the
original line price and historical tax snapshot, with cumulative rounding so the
last return credits any rounding remainder. Current tax rates do not change old orders.

Net total = original total - returned subtotal - returned tax.
Net paid = original payments - recorded refunds.
Outstanding = net total - net paid.

A credit reduces outstanding first. If net payments would exceed the remaining
total, the Admin must confirm the refund has already been settled outside StockFlow.
For a sale this is money returned to the customer; for a purchase it is money
received back from the supplier. StockFlow records that settlement but does not
send or receive money. It does not model multiple refund installments or separate
bank reconciliation. Cancellation/returns are irreversible in this version.

Reports show current net totals for original order dates; the Returns & cancellations
report separately filters reversal dates. This is not a full accounting ledger.

## Invoices

Click View invoice on a sale, or View purchase receipt on a purchase. The stable
document number derives from the order ID (INV-SO-0001 / REC-PO-0001).
Use Print / Save PDF, select "Save as PDF" or "Microsoft Print to PDF", and save.
The print stylesheet hides the sidebar and controls; no external PDF library is needed.
Original transaction snapshots, return credits, net balances and refund history are
displayed. Company and contact information uses CURRENT master data (and is labelled
as such); old documents are not immutable archived PDFs. This is a demo business
document, not a certified statutory GST invoice.

## Settings, notifications and audit

- Admin can configure company name, phone/email/address, PNG/JPEG logo up to 100 KB,
  invoice footer, stock threshold (1–1,000,000), reminder days (0–365).
- The threshold drives stock table badges, dashboard, low-stock report and alerts.
  Existing default is 5. Changes apply locally immediately; other open browsers can
  reload their app to get the latest threshold.
- Notifications are in-app, refreshed after actions/navigation and every 30 seconds.
  Payment reminders mean outstanding balances aged by configured days from the
  original order date, not contractual late payment or automated SMS/email.
  Alerts are derived from current records, not sent messages. A changed quantity or
  balance creates a new unread key; the same observed value retains its read state.
- Admin and Staff change their own passwords in My profile. New password differs
  from current, min 12 chars and at most 72 UTF-8 bytes. Old sessions are invalidated.
- Audit logs store successful app requests (including login/signup/logout, CRUD,
  order, payments, import, settings and account updates) without request bodies or
  passwords. Return/cancel entries are written atomically with the transaction.
  Other successful-request entries are best-effort post-response records. They
  are not tamper-evident, do not track manual Workbench changes, and do not record
  preceding history. Read-only log API is Admin-only.

## Permissions

Both roles: view invoices, reports and notifications; mark own alerts as read;
change own password; existing stock and order controls.
Admin only: issue returns/cancellations, later payments, edit business settings,
view audit logs, and existing restricted CRUD/import/user-management operations.
API role checks apply even when a URL is called directly.

## Acceptance checklist on your MySQL machine

1. Admin > Business settings: set company name, logo, contact, footer, threshold 8,
   reminder days 0. Dashboard and stock statuses now use 8.
2. Record a sale of 4 × ₹100 with 18% DEMO tax and pay ₹472. Print the invoice to PDF.
3. Return one item: credit ₹118, refund ₹118 (confirm settlement), +1 stock,
   net total/paid ₹354, outstanding 0. Original total remains ₹472.
4. Return remaining three items: status Returned, net total 0. Try a second reversal.
5. Record an unpaid purchase and cancel it: stock decreases by original quantity,
   outstanding becomes 0. Attempt cancellation after stock has already been sold:
   expect rejection without partial changes.
6. Record a partly paid order and return an item: credit reduces outstanding before
   requiring any refund. Attempt payment above net balance.
7. Check return report, net sales/purchase reports, outstanding lists and daily
   activity (reversal movements). Export CSV.
8. Open Notifications. Mark individual/all read and confirm a different stock value
   produces a new alert. Check Staff read state separately.
9. Profile: wrong current password is rejected; correct password change logs out
   all existing sessions. Sign in with the new password.
10. Audit logs: filter your username, verify recorded mutations only, export page.
11. Sign in as Staff: no return/cancel, business settings or audit controls.
    Check direct API calls also reject writes.
12. Recheck products, categories, contacts/taxes, signup/login, user management,
    CSV import, orders and Phase 9 reports.

## Testing in this delivery

React production build and Node syntax checks passed. Route-handler tests with a
simulated database passed partial/full returns, cancellation, refund and tax arithmetic,
stock rollback, net payments, settings, notification read state, audit roles, password
hashing and session-version increment. Phase 9 regression tests also passed. Chromium
browser integration tests with that same simulated API passed invoice print/PDF, partial
return, net balances, settings, threshold, notifications, audit, return report, profile,
mobile width and Staff restrictions. A sample PDF was verified as one A4 page. The real
MySQL migration and full Express session integration must be tested locally; the
development environment does not have your MySQL instance.
