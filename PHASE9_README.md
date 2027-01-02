# Phase 9 — Customers, Suppliers, Tax settings and CSV import

This is your uploaded, working Phase 8 project with all four new modules integrated.
Existing React/Express/MySQL dependencies, auth.js, users.js, db.js, category/product features,
and login/signup are retained. The .env file is not included. No new package is required.

## Installation (existing Phase 8 database)

1. Stop both running terminals. Save a Git commit or copy of the project, and export your existing
   inventory_db in MySQL Workbench as a backup.
2. Extract the ZIP. Open the included phase9.sql in MySQL Workbench with the Inventory System connection.
3. Execute the SQL script **once**, only after Phase 8 succeeded. It creates business_partners and tax_rates,
   then adds six columns to inventory_orders (partner_id, tax_id, subtotal, tax_name, tax_rate, tax_amount).
   Existing sales, purchases, users, products, payments and stock history are retained. Legacy customer and
   supplier names are recovered from real orders; unknown contacts stay blank. Previous orders have their
   historical totals retained with no separately recorded tax.
4. Verify SHOW TABLES and SHOW COLUMNS FROM inventory_orders. If an error occurs, stop and share the output;
   do not rerun an ALTER TABLE migration blindly.
5. Copy the contents of product-inventory-system from this archive into your original folder.
   Merge the frontend folder. Do NOT delete the original folder or your .env file;
   keep existing node_modules and .git.
6. At project root: node --env-file=.env server.js
   Expected: "Masters, tax and import tables ready!" followed by session store and server startup.
7. In another terminal: cd frontend, npm run dev. Use your normal Vite address and sign in.

If installing into a new folder rather than merging, copy your own .env to it and use npm ci at the root
and in frontend once while online; the SQL migration still requires your working Phase 8 database.
No actual credentials or installed packages are bundled.

## What changed

- masters.js: partner CRUD and order history, tax CRUD.
- import-products.js: CSV parsing, database-backed preview, atomic import and opening-stock history.
- orders.js: validates partner type and selected tax on the server. Snapshots partner name, tax name, rate,
  subtotal, tax amount and gross total. Locks master rows and product rows inside the order transaction.
- server.js: route protection, JSON size limit, startup verification of the new schema.
- frontend/src/pages/MastersPage.jsx: shared Customers, Suppliers and Tax settings component.
- frontend/src/pages/ImportProducts.jsx: upload, validation and import.
- frontend/src/pages/OrderPages.jsx: customer/supplier dropdown, optional tax dropdown, amount breakdown.
- frontend/src/pages/TransactionReports.jsx: extra tax amount and CSV columns.
- frontend/src/components/Dashboard.jsx and Sidebar.jsx: actual route destinations and Admin-only import.
- frontend/src/api.js, App.jsx: prompt login again when protected API sessions expire.
- frontend/src/pages/Profile.jsx and masters.css: permissions text and styles.

## Permissions

Both Staff and Admin can view customers/suppliers/tax rates, view histories and record purchase/sales orders.
Admin only can add/edit/delete masters or import products. Contacts linked to orders are protected by a foreign
key. Removing a tax rate does not remove past rates/amounts from orders. Staff cannot invoke import or master
write APIs; frontend restrictions are not the only security check.

## Test checklist

1. Open Masters > Customers, add a customer with phone, email and address; edit it, search and view history.
2. Open Masters > Suppliers, add a supplier. Add an unused contact and delete it; contacts with order history
   must not be deletable.
3. Open Masters > Tax settings, enter your chosen demonstration rate (e.g. 18%). This is a configurable
   order-wide tax, not a claim about the legally applicable GST rate for any product.
4. Make a purchase for that supplier with one product, 5 units × ₹100, selecting the demonstration 18% rate.
   Subtotal ₹500, tax ₹90, total ₹590. Stock increases by 5 (no price change in the catalog).
5. Record a sale using a customer; stock decreases. Attempt overselling; no stock/order change.
6. Edit or delete the tax rate. Review the original order details; ₹590 remains unchanged.
7. View contact history and Reports > Sales/Purchase report. CSV reports include tax breakdown.
8. Admin: Import Data > Import products. Download the CSV template and add rows using existing category names.
   Preview first, then import. No rows are inserted if any row is invalid.
9. Import the same file again: duplicate name/category rows are rejected. Try a missing category, price < 0,
   invalid quantity, or name longer than 15 characters. Confirm validation before save.
10. Check imported items in Stock items and Daily activity report.
11. Sign in as Staff: view masters, record orders, but no master mutations or import. Direct /import/products
    redirects, and protected APIs reject unauthorized writes.

## CSV format
Name,Category,Price,Quantity

Optional ID is accepted but ignored (MySQL allocates IDs). CSVs must be UTF-8, comma-separated and ≤128 KB,
at most 500 rows. Quoted values and escaped quotes are supported. Product names must have 1–15 characters;
price is non-negative with up to two decimals; quantity is a non-negative integer; categories must already
exist. The import never overwrites existing products. Duplicate matching is case-insensitive and accent-insensitive.
Commit repeats validation against current MySQL records in a transaction and either inserts all rows or none.
Direct product CRUD remains unchanged, so this is import-level duplicate prevention, not a global unique
constraint on products. Stock opening records are created for imported positive quantities.

## Tax scope / historical data
One optional percentage rate per order, applied to the pre-tax subtotal, rounded once to the nearest paisa.
Rates are user configured; no rates are assumed as legally correct. No automatic per-product tax classification,
CGST/SGST/IGST split, statutory filing, or tax-compliant invoice claims. Older orders retain their original amount
and stored party name. New orders require a registered contact of the matching type. Previously recorded party
names are used to populate the master records automatically during migration.

## Verification
The user-uploaded frontend builds successfully, and API route-handler tests with a simulated database verify
contact CRUD, authorization, historical snapshots, tax arithmetic, rollback, CSV validation and duplicate detection.
A browser integration test with the same simulated API also passed customer/supplier and tax creation, taxed purchase, sale, customer order history, CSV import, mobile width, and Staff restrictions.
The real MySQL migration and live database integration must be verified on your Windows machine.
