
const express = require("express");
const path = require("path");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);

const db = require("./db");
const auth = require("./auth");

const app = express();
const PORT = 3000;

// Check session secret
if (!process.env.SESSION_SECRET) {
  console.error("SESSION_SECRET is missing in .env");
  process.exit(1);
}

// JSON middleware
app.use(express.json());

// Create MySQL session store
const sessionStore = new MySQLStore({}, db);

// Session middleware
app.use(session({
  name: "stockflow.sid",

  secret: process.env.SESSION_SECRET,

  store: sessionStore,

  resave: false,

  saveUninitialized: false,

  cookie: {
    httpOnly: true,
    secure: false,
    sameSite: "strict",
    maxAge: 8 * 60 * 60 * 1000
  }
}));

// Serve existing frontend files
app.use(express.static(
  path.join(__dirname, "public")
));

// Authentication routes
app.use("/api", auth.router);

// Protect all product APIs
app.use("/api/products", auth.requireLogin);

// Validate product details
function validateProduct(data) {

  if (!data || typeof data !== "object") {
    return "Invalid product data";
  }

  // Validate name
  if (
    typeof data.name !== "string" ||
    !data.name.trim() ||
    data.name.trim().length > 15
  ) {
    return "Product name must contain 1 to 15 characters";
  }

  // Validate category
  if (
    typeof data.category !== "string" ||
    !data.category.trim() ||
    data.category.trim().length > 100
  ) {
    return "Invalid category";
  }

  // Validate numeric input types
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

  // Validate price
  if (
    !Number.isFinite(price) ||
    price < 0 ||
    price > 99999999.99
  ) {
    return "Invalid price";
  }

  // Validate quantity
  if (
    !Number.isInteger(quantity) ||
    quantity < 0 ||
    quantity > 2147483647
  ) {
    return "Invalid quantity";
  }

  return null;
}

// Validate product ID
function validId(id) {
  return /^\d+$/.test(id) &&
    Number.isSafeInteger(Number(id)) &&
    Number(id) > 0;
}

// GET: Read all products
// Admin and Staff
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

    res.status(500).json({
      message: "Unable to load products"
    });
  }
});

// POST: Add new product
// Admin and Staff
app.post("/api/products", async (req, res) => {

  try {

    const error = validateProduct(req.body);

    if (error) {
      return res.status(400).json({
        message: error
      });
    }

    const name = req.body.name.trim();
    const category = req.body.category.trim();

    const price = Number(
      Number(req.body.price).toFixed(2)
    );

    const quantity = Number(req.body.quantity);

    const [result] = await db.execute(
      `INSERT INTO products
       (name, category, price, quantity)
       VALUES (?, ?, ?, ?)`,
      [name, category, price, quantity]
    );

    res.status(201).json({
      id: result.insertId,
      name,
      category,
      price,
      quantity
    });

  } catch (error) {

    console.error(error.message);

    res.status(500).json({
      message: "Unable to add product"
    });
  }
});

// PUT: Update product
// Admin and Staff
app.put("/api/products/:id", async (req, res) => {

  try {

    if (!validId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid product ID"
      });
    }

    const id = Number(req.params.id);

    const error = validateProduct(req.body);

    if (error) {
      return res.status(400).json({
        message: error
      });
    }

    const name = req.body.name.trim();
    const category = req.body.category.trim();

    const price = Number(
      Number(req.body.price).toFixed(2)
    );

    const quantity = Number(req.body.quantity);

    const [result] = await db.execute(
      `UPDATE products
       SET name = ?,
           category = ?,
           price = ?,
           quantity = ?
       WHERE id = ?`,
      [name, category, price, quantity, id]
    );

    if (result.affectedRows === 0) {

      const [existing] = await db.execute(
        "SELECT id FROM products WHERE id = ?",
        [id]
      );

      if (existing.length === 0) {
        return res.status(404).json({
          message: "Product not found"
        });
      }
    }

    res.json({
      id,
      name,
      category,
      price,
      quantity
    });

  } catch (error) {

    console.error(error.message);

    res.status(500).json({
      message: "Unable to update product"
    });
  }
});

// DELETE: Delete product
// Admin only
app.delete(
  "/api/products/:id",
  auth.requireAdmin,
  async (req, res) => {

    try {

      if (!validId(req.params.id)) {
        return res.status(400).json({
          message: "Invalid product ID"
        });
      }

      const id = Number(req.params.id);

      const [result] = await db.execute(
        "DELETE FROM products WHERE id = ?",
        [id]
      );

      if (result.affectedRows === 0) {

        return res.status(404).json({
          message: "Product not found"
        });
      }

      res.json({
        message: "Product deleted successfully"
      });

    } catch (error) {

      console.error(error.message);

      res.status(500).json({
        message: "Unable to delete product"
      });
    }
  }
);

// Handle unknown API routes
app.use("/api", (req, res) => {

  res.status(404).json({
    message: "API route not found"
  });

});

// Error-handling middleware
app.use((err, req, res, next) => {

  if (err.type === "entity.parse.failed") {

    return res.status(400).json({
      message: "Invalid JSON"
    });

  }

  console.error(err.message);

  res.status(err.status || 500).json({
    message: "Request could not be processed"
  });

});

// Verify database and start server
async function startServer() {

  try {

    await db.query("SELECT 1");

    console.log("MySQL connected successfully!");

    // Verify MySQL session store
    await sessionStore.onReady();

    console.log("MySQL session store ready!");

    app.listen(PORT, "127.0.0.1", () => {

      console.log(
        `Express server running at http://localhost:${PORT}`
      );

    });

  } catch (error) {

    console.error(
      "Server startup failed:",
      error.message
    );

    process.exit(1);

  }
}

startServer();
