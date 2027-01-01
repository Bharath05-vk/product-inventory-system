
const http = require("http");
const fs = require("fs");
const path = require("path");
const db = require("./db");

const PORT = 3000;
const PUBLIC = path.join(__dirname, "public");

// Send JSON response
function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json"
  });

  res.end(JSON.stringify(data));
}

// Read request body
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", chunk => {
      body += chunk;
    });

    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });

    req.on("error", reject);
  });
}

// Validate product details
function validateProduct(data) {

  // Product name validation
  if (
    typeof data.name !== "string" ||
    !data.name.trim() ||
    data.name.trim().length > 15
  ) {
    return "Product name must contain 1 to 15 characters";
  }

  // Category validation
  if (
    typeof data.category !== "string" ||
    !data.category.trim() ||
    data.category.trim().length > 100
  ) {
    return "Invalid category";
  }

  // Check missing numeric values
  if (
    data.price == null ||
    data.quantity == null ||
    String(data.price).trim() === "" ||
    String(data.quantity).trim() === "" ||
    typeof data.price === "boolean" ||
    typeof data.quantity === "boolean" ||
    typeof data.price === "object" ||
    typeof data.quantity === "object"
  ) {
    return "Price and quantity are required";
  }

  const price = Number(data.price);
  const quantity = Number(data.quantity);

  // Price validation
  if (
    !Number.isFinite(price) ||
    price < 0 ||
    price > 99999999.99
  ) {
    return "Invalid price";
  }

  // Quantity validation
  if (
    !Number.isInteger(quantity) ||
    quantity < 0 ||
    quantity > 2147483647
  ) {
    return "Invalid quantity";
  }

  return null;
}

// Create HTTP server
const server = http.createServer(async (req, res) => {

  const url = new URL(
    req.url,
    `http://${req.headers.host}`
  );

  const pathname = url.pathname;

  // LOGIN
  if (
    pathname === "/api/login" &&
    req.method === "POST"
  ) {
    try {
      const data = await readBody(req);

      const username = String(data.username || "").trim();
      const password = String(data.password || "");

      if (
        username === "admin" &&
        password === "admin123"
      ) {
        return send(res, 200, {
          success: true,
          username: "admin"
        });
      }

      return send(res, 401, {
        message: "Invalid username or password"
      });

    } catch (error) {
      return send(res, 400, {
        message: error.message
      });
    }
  }

  // GET: Read all products
  if (
    pathname === "/api/products" &&
    req.method === "GET"
  ) {
    try {

      const [rows] = await db.query(
        "SELECT * FROM products ORDER BY id DESC"
      );

      // Convert MySQL DECIMAL values into numbers
      const products = rows.map(p => ({
        ...p,
        price: Number(p.price)
      }));

      return send(res, 200, products);

    } catch (error) {

      console.error(error.message);

      return send(res, 500, {
        message: "Unable to load products"
      });
    }
  }

  // POST: Add new product
  if (
    pathname === "/api/products" &&
    req.method === "POST"
  ) {
    try {

      const data = await readBody(req);

      const validationError = validateProduct(data);

      if (validationError) {
        return send(res, 400, {
          message: validationError
        });
      }

      const name = data.name.trim();
      const category = data.category.trim();
      const price = Number(
        Number(data.price).toFixed(2)
      );
      const quantity = Number(data.quantity);

      // Insert product into MySQL
      const [result] = await db.execute(
        `INSERT INTO products
         (name, category, price, quantity)
         VALUES (?, ?, ?, ?)`,
        [name, category, price, quantity]
      );

      const newProduct = {
        id: result.insertId,
        name,
        category,
        price,
        quantity
      };

      return send(res, 201, newProduct);

    } catch (error) {

      console.error(error.message);

      return send(res, 500, {
        message: "Unable to add product"
      });
    }
  }

  // Match /api/products/:id
  const productRoute = pathname.match(
    /^\/api\/products\/(\d+)$/
  );

  // PUT: Update existing product
  if (
    productRoute &&
    req.method === "PUT"
  ) {
    try {

      const id = Number(productRoute[1]);

      const data = await readBody(req);

      const validationError = validateProduct(data);

      if (validationError) {
        return send(res, 400, {
          message: validationError
        });
      }

      const name = data.name.trim();
      const category = data.category.trim();
      const price = Number(
        Number(data.price).toFixed(2)
      );
      const quantity = Number(data.quantity);

      // Update product in MySQL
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
          return send(res, 404, {
            message: "Product not found"
          });
        }
      }

      const updatedProduct = {
        id,
        name,
        category,
        price,
        quantity
      };

      return send(res, 200, updatedProduct);

    } catch (error) {

      console.error(error.message);

      return send(res, 500, {
        message: "Unable to update product"
      });
    }
  }

  // DELETE: Delete product
  if (
    productRoute &&
    req.method === "DELETE"
  ) {
    try {

      const id = Number(productRoute[1]);

      const [result] = await db.execute(
        "DELETE FROM products WHERE id = ?",
        [id]
      );

      if (result.affectedRows === 0) {
        return send(res, 404, {
          message: "Product not found"
        });
      }

      return send(res, 200, {
        message: "Product deleted successfully"
      });

    } catch (error) {

      console.error(error.message);

      return send(res, 500, {
        message: "Unable to delete product"
      });
    }
  }

  // Unknown API routes
  if (pathname.startsWith("/api/")) {
    return send(res, 404, {
      message: "API route not found"
    });
  }

  // Serve frontend files
  const requested = pathname === "/"
    ? "index.html"
    : pathname.slice(1);

  const filePath = path.resolve(PUBLIC, requested);

  // Prevent access outside public folder
  if (!filePath.startsWith(PUBLIC + path.sep)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  const types = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript"
  };

  fs.readFile(filePath, (err, content) => {

    if (err) {
      res.writeHead(404);
      return res.end("File not found");
    }

    res.writeHead(200, {
      "Content-Type":
        types[path.extname(filePath)] ||
        "application/octet-stream"
    });

    res.end(content);
  });
});

// Verify database and start server
async function startServer() {

  try {

    await db.query("SELECT 1");

    console.log("MySQL connected successfully!");

    server.listen(PORT, "127.0.0.1", () => {

      console.log(
        `Server running at http://localhost:${PORT}`
      );

    });

  } catch (error) {

    console.error(
      "Database connection failed:",
      error.message
    );

    process.exit(1);
  }
}

startServer();
