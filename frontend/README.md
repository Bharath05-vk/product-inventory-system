# StockFlow — React frontend upgrade

A new React/Vite interface for the existing Product Inventory System. The Express
backend, MySQL database, existing public folder and API contract stay unchanged.

## Local setup (Windows / Antigravity)

1. Extract the supplied archive into the cloned product-inventory-system project root.
   The archive contains a single frontend folder. Do not replace the existing server.js,
   db.js, public folder or .env.
2. In terminal 1, from the project root:

       node --env-file=.env server.js

   The existing Express API should be running on port 3000.

3. In terminal 2, from the project root:

       cd frontend
       npm ci
       npm run dev

4. Browse http://localhost:5173. The Vite server proxies /api to
   http://127.0.0.1:3000. The old UI is still available at http://localhost:3000.
   Sign in using your existing local demo account admin / admin123.

The frontend has no static demo product records. It fetches real products from
GET /api/products. An internet connection may be needed for the first npm ci.
After installing the packages, the interface has no external CDN, font or image
dependency.

## Files

- src/main.jsx: mounts the React app.
- src/App.jsx: selects login or dashboard using the existing demo login flag.
- src/components/Login.jsx: login form and brand.
- src/components/Dashboard.jsx: state, API calls, metrics and navigation.
- src/components/ProductForm.jsx: controlled add/edit fields.
- src/components/ProductTable.jsx: search/filter/sort controls and table actions.
- src/api.js: fetch helper, formatting, category list, stock policy, CSV export.
- src/styles.css: responsive design.
- vite.config.js: local API proxy.

Each component uses plain JavaScript, React hooks and CSS; there is no React Router,
Redux, Tailwind or TypeScript. Lucide React provides icons. The optional StockFlow
brand is just the display name and does not change the MySQL schema.

## Existing API endpoints

- POST /api/login
- GET /api/products
- POST /api/products
- PUT /api/products/:id
- DELETE /api/products/:id

The backend's category list, validation, existing credentials and API shape must
remain compatible with the local project. The dashboard's 'Needs restock' card
counts products at 5 units or fewer (including zero), matching the old low-stock
filter. Stock health separates 1–5 and zero. CSV exports all products.

## Verification

Test sign-in and incorrect credentials, show/hide password, add/edit/delete,
quick +/- adjustments, 15-character name cap, price/quantity validation,
combined filters, sorting, CSV, refresh and logout. Verify data in MySQL Workbench.
Run npm run build in the frontend to make a production build; it creates dist/.
Deployment is not part of this phase. Do not deploy the current demo backend publicly.

## Important security limits

The old login checks a hardcoded demo account and uses localStorage only to remember
the username. This is not server-side authentication or authorization; the product
APIs are not protected. This version is for local development only. Before deployment,
replace demo login with server-side authentication and remove the demo credentials.
The existing quick stock buttons issue a full PUT update, so simultaneous users can
overwrite one another's changes. A dedicated transactional stock API is a later step.
Never commit .env or node_modules.

## Git

After manual testing, from the project root:

    git status
    git add frontend
    git diff --cached --stat
    git commit -m "Add responsive React inventory frontend"
    git push origin main

Use your actual branch name if it differs. The nested .gitignore excludes frontend
dependencies, build output and environment files.
