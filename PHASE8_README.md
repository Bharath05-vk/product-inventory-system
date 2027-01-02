# StockFlow Phase 8 — Orders, Reports and User Management

This is an incremental update for your working Phase 7 React + Express + MySQL project.
It uses your supplied auth.js (bcryptjs, express-rate-limit, session user object) and existing
db.js, .env, users, categories and products tables. No passwords, .env, node_modules or mock data are included.

## Before installing

1. Stop your running backend and Vite.
2. Commit the working code or back up the folder and export inventory_db using MySQL Workbench.
3. In Workbench, open phase8.sql (File > Open SQL Script) and execute it once.
   It creates inventory_orders, inventory_order_items, inventory_payments and stock_movements.
   It also adds users.session_version for account session revocation.
   Existing product/category/user rows are retained.
   If the ALTER line reports that session_version already exists, skip only that line.
   If any other SQL error occurs, stop and fix it before replacing files.
4. Verify SHOW TABLES and SHOW COLUMNS FROM users LIKE 'session_version' succeed.

## Install the ZIP

Extract the archive. Copy its contents into your existing product-inventory-system project root.
Merge the frontend folder, do NOT delete it. Replace only the included files.

Backend:
  server.js        replacement (existing CRUD plus routes and movement logging)
  auth.js          replacement (same signup/login, adds session version)
  orders.js        new (order/payment/movement APIs, transaction helper)
  users.js         new (user management and current-session role verification)

Frontend:
  components/Dashboard.jsx   replacement (routes + safe stock adjustments)
  components/Sidebar.jsx     replacement (unflags completed modules)
  pages/OrderPages.jsx       new
  pages/TransactionReports.jsx new
  pages/UsersPage.jsx        new
  pages/Profile.jsx          replacement (permissions)
  modules.css                new

Keep your db.js, .env, package.json, package-lock.json, frontend package files,
App.jsx, Login.jsx, api.js, ProductForm.jsx, ProductTable.jsx, category pages and other existing files.
No new npm dependency is required if your original project runs successfully.

## Run

From the project root:
  node --env-file=.env server.js

From another terminal:
  cd frontend
  npm run dev

Use the Vite URL as usual. Sign in again: Phase 7 sessions lack the new accountVersion,
so they deliberately expire. Use the same username, role, and password. Existing bcrypt hashes are retained.

## User-facing features

- Purchase orders are stored receipts of goods already received. Selecting existing products, supplier name,
  quantities, editable unit costs and initial amount paid increases stock when saved.
- Sales orders record completed sales to a named customer. They decrease stock only if every selected item has
  sufficient quantity. Every order can have up to 50 distinct product lines.
- Both save order headers, historical product names, categories and unit prices, payment records and stock movements
  in a single MySQL transaction. All changes roll back if a line fails.
- Order details show item history and payments. Admin can record additional payments against an outstanding balance.
- Daily activity report includes opening stock on newly created products, order stock movements, manual changes
  and product deletion after this upgrade. No prior movement history is invented.
- Sales/purchase reports, current outstanding balances, purchase order details, date/search filters and CSV.
- Manage users: create Admin/Staff with bcrypt (cost 12, password min 12 chars, max 72 UTF-8 bytes),
  list accounts without hashes, change another account's role, reset its password, delete it.
  A role or password change increments session_version; deleted accounts are rejected too.
  The current account cannot be edited/deleted through Manage Users to prevent lockout.

## Permissions

Admin and Staff: create receipts/sales, read inventories, orders/reports and use existing product add/edit/stock controls.
Admin only: manage categories, delete products, record later payments, manage user accounts.
Server verifies the current database role/session version instead of trusting UI controls.

## Testing checklist (on your local MySQL)

1. Add a product with 10 units. Record a purchase of 5 at a chosen unit cost: stock becomes 15.
2. Record a sale of 3: stock becomes 12.
3. Attempt sale of 13: expect insufficient stock, stock remains 12 and no order is saved.
4. Create a two-product order where one line has insufficient stock: verify both quantities remain unchanged.
5. Create a partly paid order; open details and add the remaining payment as Admin. Outstanding becomes zero.
6. View Reports > Daily activity, Sales report, Purchase report, outstanding lists and order details; export CSV.
7. Modify quantity using +/- or a product edit; verify adjustment history. Delete a test item that has order history;
   historical order item names/prices should remain.
8. Admin creates a Staff account, signs in with it in another browser, then changes its role or resets its password
   as Admin. Old session must be rejected; log in again with the new role/password.
9. Staff must not see Manage Users or later-payment controls. Access /users directly redirects;
   backend /api/users returns 403 for Staff.
10. Recheck category CRUD, product form, existing login/signup and inventory reports.

## Database and API design to explain

- inventory_orders: order header (type, party, total, paid, creator, time).
- inventory_order_items: many items per order, saved product details at transaction time.
- inventory_payments: initial and later payment records per order.
- stock_movements: stock movements and resulting stock; optional order reference.
- users.session_version: prevents old sessions from keeping access after an account change.
- SELECT ... FOR UPDATE locks product rows in ascending ID order inside beginTransaction/commit/rollback.
- Product quick stock buttons now use PATCH /api/products/:id/stock, a locked incremental adjustment;
  product edits send expectedQuantity to reject stale stock overwrites.
- GET/POST /api/orders, GET /api/orders/:id, POST /api/orders/:id/payments,
  GET /api/movements; GET/POST /api/users, PUT/DELETE /api/users/:id,
  POST /api/users/:id/password.

## Scope and testing notes

Supplier/customer names are entered directly because separate master records, tax and import weren't requested.
Orders are final receipts/completed sales, not a pending/approval/shipping workflow. No cancel/return/refund;
payments are incremental (no reversal). The existing product's catalog price is not overwritten by purchase
cost or sale price. Reports show order totals, not profit or GST. Later payments are shown in order detail.
Historical order snapshots survive product deletion via ON DELETE SET NULL. Earlier stock changes are not recovered.
Lists are designed for a local interview/demo-sized inventory, not paginated enterprise use.

Backend JavaScript syntax was checked; order/user handlers tested using a simulated database and real bcrypt;
Vite built and browser tests checked orders, reports, payments, user controls and responsive navigation.
Actual MySQL/Express session integration on your Windows machine must be verified using the checklist.
