# StockFlow — Separate dashboard pages

This is a frontend-only update for the existing React, Node.js and MySQL project.
It retains your existing login/signup, backend, product data and StockFlow theme.

## Install

1. Keep a backup or commit your working project first.
2. Extract this ZIP, then copy its frontend folder into your existing
   product-inventory-system folder. Merge folders and replace Dashboard.jsx.
   Do not delete your existing frontend folder.
3. In PowerShell, from the project root:

   cd frontend
   npm install react-router-dom@7
   npm run dev

4. In another terminal, from the project root, start your existing backend:

   node --env-file=.env server.js

5. Open the URL printed by Vite. Sign in using your existing account.

This patch assumes the existing App passes user (username string), role
("admin" or "staff") and onLogout to Dashboard, and the existing ProductTable
hides the delete button when onDelete is null. The existing Login.jsx exports
Brand. Existing api.js and the product form/table components are reused.

## Pages working with your current product API

- /dashboard — overview and stock health
- /products — existing product CRUD, search, category filter, sorting and quantity controls
- /masters/categories — read-only category overview using existing products and category options
- /reports/inventory — category totals, inventory valuation and CSV export
- /reports/low-stock — products with quantity <= the existing low-stock limit (includes zero)
- /profile — signed-in username and role

The sidebar has expandable Masters, Import data and Reports menus. Manage users
is admin-only; Staff cannot see product delete controls. Existing backend role
checks remain necessary and are not modified here.

## Planned routes

Purchase orders, Sales orders, Customers, Suppliers, Tax settings, Import products,
Daily activity report, Sales report, Purchase report, Sales outstanding, Purchase
outstanding, Purchase order details and Manage users have navigation routes but
are clearly labeled as planned. No mock business records or fake transactions
are used. They require additional MySQL tables and backend APIs.

## Files to understand for interviews

- components/Sidebar.jsx: nav links and expandable menu state
- components/Dashboard.jsx: shared product state, API actions and routing
- pages/Overview.jsx: dashboard calculations
- pages/Products.jsx: existing product form and table
- pages/Reports.jsx: category and inventory calculations
- pages/Profile.jsx: role and username display
- pages/PlannedPage.jsx: reusable placeholder for future modules
- navigation.css: layout and responsive navigation styles

No credentials, node_modules, original frontend assets or database files are
included. The patch built successfully and navigation/product operations and
Staff UI restrictions were checked with a temporary API, not your live MySQL server.
