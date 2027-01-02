const express = require("express");
const path = require("path");
const fs = require("node:fs");
const security = require("./security");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);

const db = require("./db");
const auth = require("./auth");
const orders = require("./orders");
const users = require("./users");
const masters = require("./masters");
const productImport = require("./import-products");
const returns = require("./returns");
const settings = require("./settings");
const notifications = require("./notifications");
const audit = require("./audit");

const email = require("./email-automation");
const app = express();
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || (security.production ? "0.0.0.0" : "127.0.0.1");
app.disable("x-powered-by");
if (security.production) {
  if (!process.env.APP_ORIGIN || (process.env.SESSION_SECRET || "").length < 32) {
    console.error("Production requires HTTPS APP_ORIGIN and a strong SESSION_SECRET (32+ characters).");
    process.exit(1);
  }
  // Set only behind a trusted reverse proxy that terminates HTTPS.
  if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
}
app.use(security.headers);
app.use("/api", security.apiSecurity);

if (!process.env.SESSION_SECRET) {
  console.error("SESSION_SECRET is missing in .env");
  process.exit(1);
}

app.use(express.json({ limit: "512kb" }));

const sessionStore = new MySQLStore({}, db);

app.use(session({
  name: "stockflow.sid",
  secret: process.env.SESSION_SECRET,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: security.production,
    sameSite: "strict",
    maxAge: 8 * 60 * 60 * 1000
  }
}));

app.use(audit.auditMiddleware);
// Serve the React build in combined production mode; skip for API-only hosts like Render.
const frontend = path.join(__dirname, "frontend", "dist");
const serveFrontend = security.production && (
  process.env.SERVE_FRONTEND === "true" ||
  (process.env.SERVE_FRONTEND !== "false" && fs.existsSync(path.join(frontend, "index.html")))
);
if (serveFrontend) app.use(express.static(frontend));
app.get("/healthz", (req,res) => res.json({ status: "ok" }));

// Check an existing session on /me before returning its role.
// Existing login, signup and logout routes are otherwise unchanged.
app.use("/api/me", (req, res, next) => {
  if (req.session?.user) {
    return users.requireCurrentUser(req, res, next);
  }
  next();
});
app.use("/api", auth.router);

// Both Admin and Staff must log in to access these APIs.
app.use("/api/products", auth.requireLogin, users.requireCurrentUser);
app.use("/api/categories", auth.requireLogin, users.requireCurrentUser);
app.use("/api/orders", auth.requireLogin, users.requireCurrentUser);
app.use("/api/movements", auth.requireLogin, users.requireCurrentUser);
app.use("/api/users", auth.requireLogin, users.requireCurrentUser, users.requireCurrentAdmin);
app.use("/api/partners", auth.requireLogin, users.requireCurrentUser);
app.use("/api/taxes", auth.requireLogin, users.requireCurrentUser);
app.use("/api/import", auth.requireLogin, users.requireCurrentUser, users.requireCurrentAdmin);
for (const route of ["/api/returns", "/api/settings", "/api/profile", "/api/notifications", "/api/audit"]) {
  app.use(route, auth.requireLogin, users.requireCurrentUser);
}
app.use("/api/analytics", auth.requireLogin, users.requireCurrentUser);
app.use("/api/email", auth.requireLogin, users.requireCurrentUser, users.requireCurrentAdmin);
app.use("/api/backup", auth.requireLogin, users.requireCurrentUser, users.requireCurrentAdmin);
app.use("/api", require("./backup").router);
app.use("/api", require("./invoice-download"));
app.use("/api", require("./analytics"));
app.use("/api", email.router);
app.use("/api", returns.router);
app.use("/api", settings.router);
app.use("/api", notifications.router);
app.use("/api", audit.router);
app.use("/api", masters.router);
app.use("/api", productImport.router);
app.use("/api", orders.router);
app.use("/api", users.router);

function validId(id) {
  return /^\d+$/.test(id) &&
    Number.isSafeInteger(Number(id)) &&
    Number(id) > 0;
}

// CATEGORY VALIDATION

function validateCategory(data) {
  if (
    !data ||
    typeof data.name !== "string" ||
    !data.name.trim() ||
    data.name.trim().length > 100
  ) {
    return "Category name must contain 1 to 100 characters";
  }

  return null;
}

// Convert a submitted category name to the name stored in MySQL.
async function findCategory(name) {
  const [rows] = await db.execute(
    "SELECT name FROM categories WHERE name = ?",
    [name.trim()]
  );

  return rows.length ? rows[0].name : null;
}

// CATEGORY CRUD

// GET: View categories and the number of product records per category.
app.get("/api/categories", async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT c.id, c.name, COUNT(p.id) AS productCount
       FROM categories c
       LEFT JOIN products p ON p.category = c.name
       GROUP BY c.id, c.name
       ORDER BY c.name ASC`
    );

    res.json(rows.map(c => ({
      ...c,
      productCount: Number(c.productCount)
    })));
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: "Unable to load categories" });
  }
});

// POST: Add category (Admin only).
app.post("/api/categories", users.requireCurrentAdmin, async (req, res) => {
  try {
    const error = validateCategory(req.body);

    if (error) {
      return res.status(400).json({ message: error });
    }

    const name = req.body.name.trim();

    const [result] = await db.execute(
      "INSERT INTO categories (name) VALUES (?)",
      [name]
    );

    res.status(201).json({
      id: result.insertId,
      name,
      productCount: 0
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Category already exists" });
    }

    console.error(error.message);
    res.status(500).json({ message: "Unable to add category" });
  }
});

// PUT: Rename category (Admin only).
// The MySQL foreign key ON UPDATE CASCADE updates linked products.
app.put("/api/categories/:id", users.requireCurrentAdmin, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: "Invalid category ID" });
    }

    const error = validateCategory(req.body);

    if (error) {
      return res.status(400).json({ message: error });
    }

    const id = Number(req.params.id);
    const name = req.body.name.trim();

    const [result] = await db.execute(
      "UPDATE categories SET name = ? WHERE id = ?",
      [name, id]
    );

    if (result.affectedRows === 0) {
      const [existing] = await db.execute(
        "SELECT id FROM categories WHERE id = ?",
        [id]
      );

      if (existing.length === 0) {
        return res.status(404).json({ message: "Category not found" });
      }
    }

    res.json({ id, name, message: "Category updated successfully" });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Category already exists" });
    }

    console.error(error.message);
    res.status(500).json({ message: "Unable to update category" });
  }
});

// DELETE: Delete unused category (Admin only).
// MySQL ON DELETE RESTRICT prevents deletion of categories in use.
app.delete("/api/categories/:id", users.requireCurrentAdmin, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: "Invalid category ID" });
    }

    const id = Number(req.params.id);

    const [result] = await db.execute(
      "DELETE FROM categories WHERE id = ?",
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Category not found" });
    }

    res.json({ message: "Category deleted successfully" });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2" ||
        error.code === "ER_ROW_IS_REFERENCED") {
      return res.status(409).json({
        message: "Cannot delete category because products are using it"
      });
    }

    console.error(error.message);
    res.status(500).json({ message: "Unable to delete category" });
  }
});

// PRODUCT VALIDATION

function validateProduct(data) {
  if (!data || typeof data !== "object") {
    return "Invalid product data";
  }

  if (
    typeof data.name !== "string" ||
    !data.name.trim() ||
    data.name.trim().length > 15
  ) {
    return "Product name must contain 1 to 15 characters";
  }

  if (
    typeof data.category !== "string" ||
    !data.category.trim() ||
    data.category.trim().length > 100
  ) {
    return "Invalid category";
  }

  if (
    !["number", "string"].includes(typeof data.price) ||
    !["number", "string"].includes(typeof data.quantity) ||
    String(data.price).trim() === "" ||
    String(data.quantity).trim() === ""
  ) {
    return "Price and quantity are required";
  }

  const price = Number(data.price);
  const quantity = Number(data.quantity);

  if (
    !Number.isFinite(price) ||
    price < 0 ||
    price > 99999999.99
  ) {
    return "Invalid price";
  }

  if (
    !Number.isInteger(quantity) ||
    quantity < 0 ||
    quantity > 2147483647
  ) {
    return "Invalid quantity";
  }

  return null;
}

// PRODUCT CRUD

// GET: Read products (Admin and Staff).
app.get("/api/products", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT * FROM products ORDER BY id DESC"
    );

    const products = rows.map(p => ({
      ...p,
      price: Number(p.price)
    }));

    res.json(products);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: "Unable to load products" });
  }
});

// POST: Add product (Admin and Staff).
app.post("/api/products", async (req, res) => {
  try {
    const error = validateProduct(req.body);

    if (error) {
      return res.status(400).json({ message: error });
    }

    const name = req.body.name.trim();

    // Only allow existing categories.
    const category = await findCategory(req.body.category);

    if (!category) {
      return res.status(400).json({
        message: "Select an existing category"
      });
    }

    const price = Number(Number(req.body.price).toFixed(2));
    const quantity = Number(req.body.quantity);
    const sku = req.body.sku === undefined ? undefined : String(req.body.sku).trim().toUpperCase();
    if (sku && !/^[A-Z0-9-]{1,40}$/.test(sku)) return res.status(400).json({message:"SKU must contain letters, digits or hyphens"});

    const result = await orders.transaction(async conn => {
      const [inserted] = await conn.execute(
        `INSERT INTO products (name, category, price, quantity, sku)
         VALUES (?, ?, ?, ?, ?)`,
        [name, category, price, quantity, sku || null]
      );
      if (quantity > 0) await orders.movement(conn, {
        productId: inserted.insertId, productName: name, type: "opening",
        change: quantity, after: quantity, actor: req.inventoryUser.username
      });
      return inserted;
    });

    res.status(201).json({
      id: result.insertId,
      name,
      category,
      price,
      quantity, sku: sku || null
    });
  } catch (error) {
    if(error.code === "ER_DUP_ENTRY") return res.status(409).json({message:"SKU already exists"});
    // The category may have been deleted or renamed after the lookup.
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        message: "Category changed. Please select an existing category"
      });
    }

    console.error(error.message);
    res.status(500).json({ message: "Unable to add product" });
  }
});

// PUT: Update product (Admin and Staff).
app.put("/api/products/:id", async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const id = Number(req.params.id);
    const error = validateProduct(req.body);

    if (error) {
      return res.status(400).json({ message: error });
    }

    const name = req.body.name.trim();
    const category = await findCategory(req.body.category);

    if (!category) {
      return res.status(400).json({
        message: "Select an existing category"
      });
    }

    const price = Number(Number(req.body.price).toFixed(2));
    const quantity = Number(req.body.quantity);
    const sku = req.body.sku === undefined ? undefined : String(req.body.sku).trim().toUpperCase();
    if (sku && !/^[A-Z0-9-]{1,40}$/.test(sku)) return res.status(400).json({message:"SKU must contain letters, digits or hyphens"});

    await orders.transaction(async conn => {
      const [rows] = await conn.execute(
        "SELECT id, quantity FROM products WHERE id = ? FOR UPDATE", [id]
      );
      if (!rows.length) throw orders.problem(404, "Product not found");
      const previous = Number(rows[0].quantity);
      // An old edit must not overwrite stock changed by a new purchase/sale.
      if (req.body.expectedQuantity === undefined ? quantity !== previous :
          !Number.isInteger(req.body.expectedQuantity) || req.body.expectedQuantity !== previous) {
        throw orders.problem(409, "Stock changed. Refresh and edit the product again.");
      }
      await conn.execute(
        "UPDATE products SET name = ?, category = ?, price = ?, quantity = ?, sku = IF(?, sku, ?) WHERE id = ?",
        [name, category, price, quantity, sku === undefined, sku || null, id]
      );
      if (quantity !== previous) await orders.movement(conn, {
        productId: id, productName: name, type: "adjustment",
        change: quantity - previous, after: quantity, actor: req.inventoryUser.username
      });
    });

    res.json({ id, name, category, price, quantity, sku });
  } catch (error) {
    if(error.code === "ER_DUP_ENTRY") return res.status(409).json({message:"SKU already exists"});
    if (error.status) return res.status(error.status).json({ message: error.message });
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        message: "Category changed. Please select an existing category"
      });
    }

    console.error(error.message);
    res.status(500).json({ message: "Unable to update product" });
  }
});

// PATCH: Adjust quantity by one, without overwriting concurrent orders.
app.patch("/api/products/:id/stock", async (req, res) => {
  try {
    if (!validId(req.params.id) || ![-1, 1].includes(req.body?.delta)) {
      return res.status(400).json({ message: "Invalid stock adjustment" });
    }
    const id = Number(req.params.id);
    const delta = req.body.delta;
    const quantity = await orders.transaction(async conn => {
      const [rows] = await conn.execute(
        "SELECT name, quantity FROM products WHERE id = ? FOR UPDATE", [id]
      );
      if (!rows.length) throw orders.problem(404, "Product not found");
      const after = Number(rows[0].quantity) + delta;
      if (after < 0 || after > 2147483647) throw orders.problem(409, "Stock limit reached");
      await conn.execute("UPDATE products SET quantity = ? WHERE id = ?", [after, id]);
      await orders.movement(conn, {
        productId: id, productName: rows[0].name, type: "adjustment",
        change: delta, after, actor: req.inventoryUser.username
      });
      return after;
    });
    res.json({ id, quantity });
  } catch (error) {
    if (!error.status) console.error(error.message);
    res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to adjust stock" });
  }
});

// DELETE: Delete product (Admin only).
app.delete("/api/products/:id", users.requireCurrentAdmin, async (req, res) => {
  try {
    if (!validId(req.params.id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const id = Number(req.params.id);
    await orders.transaction(async conn => {
      const [rows] = await conn.execute("SELECT name, quantity FROM products WHERE id = ? FOR UPDATE", [id]);
      if (!rows.length) throw orders.problem(404, "Product not found");
      const product = rows[0];
      const [linked] = await conn.execute(
        "SELECT id FROM inventory_order_items WHERE product_id = ? AND returned_quantity < quantity LIMIT 1", [id]);
      if (linked.length) throw orders.problem(409, "Product has returnable order history and cannot be deleted");
      await orders.movement(conn, {
        productId: id, productName: product.name, type: "deletion",
        change: -Number(product.quantity), after: 0, actor: req.inventoryUser.username
      });
      await conn.execute("DELETE FROM products WHERE id = ?", [id]);
    });

    res.json({ message: "Product deleted successfully" });
  } catch (error) {
    if(error.code === "ER_DUP_ENTRY") return res.status(409).json({message:"SKU already exists"});
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error(error.message);
    res.status(500).json({ message: "Unable to delete product" });
  }
});

// Handle unknown API routes.
app.use("/api", (req, res) => {
  res.status(404).json({ message: "API route not found" });
});

// React Router deep links (including direct invoice links) use index.html when serving the frontend.
if (serveFrontend) app.get(/.*/, (req,res) => res.sendFile(path.join(frontend,"index.html")));

// Error-handling middleware.
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON" });
  }

  console.error(err.message);
  res.status(err.status || 500).json({
    message: "Request could not be processed"
  });
});

// Verify the database and start the server.
async function startServer() {
  try {
    await db.query("SELECT 1");
    console.log("MySQL connected successfully!");

    // Refuse to run until the category relationship is installed.
    const [constraints] = await db.query(
      `SELECT CONSTRAINT_NAME
       FROM information_schema.REFERENTIAL_CONSTRAINTS
       WHERE CONSTRAINT_SCHEMA = DATABASE()
         AND TABLE_NAME = 'products'
         AND REFERENCED_TABLE_NAME = 'categories'
         AND CONSTRAINT_NAME = 'fk_products_category'
         AND UPDATE_RULE = 'CASCADE'
         AND DELETE_RULE IN ('RESTRICT', 'NO ACTION')`
    );

    if (constraints.length === 0) {
      throw new Error("Run the Phase 7 category foreign key SQL first");
    }

    console.log("Category relationship ready!");
    await db.query("SELECT session_version FROM users LIMIT 1");
    await db.query("SELECT id FROM inventory_orders LIMIT 1");
    await db.query("SELECT id FROM inventory_order_items LIMIT 1");
    await db.query("SELECT id FROM inventory_payments LIMIT 1");
    await db.query("SELECT id FROM stock_movements LIMIT 1");
    console.log("Order and stock history tables ready!");
    await db.query("SELECT id FROM business_partners LIMIT 1");
    await db.query("SELECT id FROM tax_rates LIMIT 1");
    await db.query("SELECT partner_id, tax_id, subtotal, tax_name, tax_rate, tax_amount FROM inventory_orders LIMIT 1");
    console.log("Masters, tax and import tables ready!");
    await db.query("SELECT order_status, returned_subtotal, returned_tax, refunded_amount FROM inventory_orders LIMIT 1");
    await db.query("SELECT returned_quantity FROM inventory_order_items LIMIT 1");
    for (const table of ["order_returns", "order_return_items", "app_settings", "notification_reads", "audit_logs"]) {
      await db.query("SELECT 1 FROM " + table + " LIMIT 1");
    }
    await settings.getSettings();
    console.log("Invoices, returns, settings, notifications and audit tables ready!");

    await db.query("SELECT sku FROM products LIMIT 1");
    await db.query("SELECT id FROM email_preferences LIMIT 1");
    await db.query("SELECT attachment_name, attachment FROM email_history LIMIT 0");
    if (process.env.SERVE_FRONTEND === "true" && !fs.existsSync(path.join(frontend,"index.html")))
      throw new Error("Build the React frontend before starting production: npm ci && npm run build inside frontend");
    await sessionStore.onReady();
    console.log("MySQL session store ready!");

    app.listen(PORT, HOST, () => {
      email.tick(); setInterval(email.tick, 60000);
      console.log("Express server running on " + HOST + ":" + PORT);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
