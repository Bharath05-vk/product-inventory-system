# StockFlow Phase 7 — Database category management

This frontend-only patch is for the working Phase 6 React navigation and the completed Phase 7 category API.
It assumes the existing backend has GET/POST /api/categories, PUT/DELETE /api/categories/:id,
the required MySQL foreign key, and the existing Admin/Staff login.

## Install

1. Back up or commit the working project.
2. Extract the ZIP. Copy the included frontend folder into the existing project root.
   Merge folders and replace the included files. DO NOT delete the original frontend folder.
3. Leave server.js, auth.js, db.js, .env, api.js, Login.jsx, App.jsx and package files unchanged.
4. From the project root start: node --env-file=.env server.js
5. In a separate terminal: cd frontend, then npm run dev.
6. Sign in as Admin and open Masters > Stock categories.

No extra npm package is required.

## Test checklist

- Admin can create, rename and delete unused categories.
- Duplicate category shows the existing backend error.
- On rename, products retain their association via the existing MySQL foreign key.
- Categories linked to products have their delete controls disabled.
- Stock Items uses only live MySQL categories; deleted names disappear.
- Category counts refresh after successful product changes.
- Staff can view the category list and use the product dropdown; no category mutation controls.
- Backend role checks and foreign key remain necessary.

Existing product form, validations, reports, login, sidebar and other modules remain in use.
The old CATEGORIES constant in api.js is not used by the updated dashboard/form; api.js is intentionally kept unchanged.
Category management does not automatically merge similar names such as Grocery and Groceries; unused categories may be deleted manually.

The final frontend was checked with a Vite build and browser tests using a temporary API, not your actual MySQL database.
