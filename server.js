const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 3000;
const DB = path.join(__dirname, "products.json");
const PUBLIC = path.join(__dirname, "public");

// Create JSON file if it does not exist
if (!fs.existsSync(DB)) {
  fs.writeFileSync(DB, "[]");
}

// Read products
function getProducts() {
  return JSON.parse(fs.readFileSync(DB, "utf8"));
}

// Save products
function saveProducts(products) {
  fs.writeFileSync(DB, JSON.stringify(products, null, 2));
}

// Generate sequential IDs for existing products
function normalizeProductIds() {
  const products = getProducts();
  let changed = false;

  products.forEach((product, index) => {
    const newId = index + 1;
    if (Number(product.id) !== newId) {
      product.id = newId;
      changed = true;
    } else {
      product.id = newId;
    }
  });

  if (changed) {
    saveProducts(products);
  }
}

// Normalize existing IDs once when the server starts
normalizeProductIds();

// Send JSON response
function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(data));
}

// Read request body
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", (chunk) => {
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // POST: Simple login
  if (pathname === "/api/login" && req.method === "POST") {
    try {
      const data = await readBody(req);
      const username = String(data.username || "").trim();
      const password = String(data.password || "");

      if (username === "admin" && password === "admin123") {
        return send(res, 200, {
          success: true,
          username: "admin",
        });
      }

      return send(res, 401, {
        message: "Invalid username or password",
      });
    } catch (error) {
      return send(res, 400, {
        message: error.message,
      });
    }
  }

  // GET: Read all products
  if (pathname === "/api/products" && req.method === "GET") {
    return send(res, 200, getProducts());
  }

  // POST: Add new product
  if (pathname === "/api/products" && req.method === "POST") {
    try {
      const data = await readBody(req);

      if (
        typeof data.name !== "string" ||
        !data.name.trim() ||
        data.name.trim().length > 15
      ) {
        return send(res, 400, {
          message: "Product name must contain 1 to 15 characters",
        });
      }

      if (typeof data.category !== "string" || !data.category.trim()) {
        return send(res, 400, {
          message: "Category is required",
        });
      }

      const price = Number(data.price);
      const quantity = Number(data.quantity);

      if (
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(quantity) ||
        quantity < 0
      ) {
        return send(res, 400, {
          message: "Invalid price or quantity",
        });
      }

      const products = getProducts();
      const newId =
        products.length > 0
          ? Math.max(...products.map((p) => Number(p.id))) + 1
          : 1;

      const newProduct = {
        id: newId,
        name: data.name.trim(),
        category: data.category.trim(),
        price,
        quantity,
      };

      products.unshift(newProduct);
      saveProducts(products);

      return send(res, 201, newProduct);
    } catch (error) {
      return send(res, 400, {
        message: error.message,
      });
    }
  }

  // PUT: Update product
  if (pathname.startsWith("/api/products/") && req.method === "PUT") {
    try {
      const id = pathname.split("/").pop();
      const data = await readBody(req);
      const products = getProducts();

      const index = products.findIndex((p) => String(p.id) === id);

      if (index === -1) {
        return send(res, 404, {
          message: "Product not found",
        });
      }

      if (
        typeof data.name !== "string" ||
        !data.name.trim() ||
        data.name.trim().length > 15
      ) {
        return send(res, 400, {
          message: "Product name must contain 1 to 15 characters",
        });
      }

      if (typeof data.category !== "string" || !data.category.trim()) {
        return send(res, 400, {
          message: "Category is required",
        });
      }

      const price = Number(data.price);
      const quantity = Number(data.quantity);

      if (
        !Number.isFinite(price) ||
        price < 0 ||
        !Number.isInteger(quantity) ||
        quantity < 0
      ) {
        return send(res, 400, {
          message: "Invalid price or quantity",
        });
      }

      products[index] = {
        id: products[index].id,
        name: data.name.trim(),
        category: data.category.trim(),
        price,
        quantity,
      };

      saveProducts(products);

      return send(res, 200, products[index]);
    } catch (error) {
      return send(res, 400, {
        message: error.message,
      });
    }
  }

  // DELETE: Delete product
  if (pathname.startsWith("/api/products/") && req.method === "DELETE") {
    const id = pathname.split("/").pop();
    const products = getProducts();

    const updated = products.filter((p) => String(p.id) !== id);

    if (updated.length === products.length) {
      return send(res, 404, {
        message: "Product not found",
      });
    }

    saveProducts(updated);

    return send(res, 200, {
      message: "Product deleted successfully",
    });
  }

  // Serve frontend files
  const requested = pathname === "/" ? "index.html" : pathname.slice(1);
  const filePath = path.resolve(PUBLIC, requested);

  if (!filePath.startsWith(PUBLIC + path.sep)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  const types = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
  };

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      return res.end("File not found");
    }

    res.writeHead(200, {
      "Content-Type":
        types[path.extname(filePath)] || "application/octet-stream",
    });

    res.end(content);
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});