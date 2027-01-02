// Activity log: never store request bodies, passwords, cookies or invitation codes.
const express = require("express");
const db = require("./db");
const { safe } = require("./orders");
const router = express.Router();

async function logAudit(conn, user, action, target) {
  await conn.execute(
    "INSERT INTO audit_logs (actor, role, action, target) VALUES (?, ?, ?, ?)",
    [user.username, user.role, action, String(target).slice(0, 255)]
  );
}

const actions = {
  products: "Product", categories: "Category", partners: "Contact",
  taxes: "Tax rate", users: "User account", orders: "Order",
  settings: "Business settings", profile: "Change password", import: "CSV import"
};

// Operational audit of successful app requests. Returns are logged atomically
// in their own transaction instead. Failed requests and request bodies are omitted.
function auditMiddleware(req, res, next) {
  const method = req.method;
  const path = req.path;
  const match = path.match(/^\/api\/([a-z-]+)(?:\/([0-9]+))?(?:\/([a-z-]+))?$/);
  const previousUser = req.session?.user;
  if (match && ["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const [, resource, id, child] = match;
    res.on("finish", () => {
      if (res.statusCode < 200 || res.statusCode >= 300 || resource === "notifications" ||
        resource === "orders" && child === "returns") return;
      let user = req.inventoryUser || req.session?.user || previousUser;
      let action = "";
      if (resource === "signup") {
        user = { username: String(req.body?.username || "").trim(), role: req.body?.role };
        action = "Account signup";
      } else if (resource === "login") action = "Login";
      else if (resource === "logout") action = "Logout";
      else if (resource === "import" && child === undefined && /\/preview$/.test(path)) return;
      else if (resource === "orders" && child === "payments") action = "Record payment";
      else if (resource === "users" && child === "password") action = "Reset user password";
      else if (actions[resource]) action = actions[resource] + " — " + ({ POST: "create", PUT: "update", PATCH: "adjust", DELETE: "delete" }[method]);
      if (user?.username && action) logAudit(db, user, action, id ? resource + " #" + id : path)
        .catch(error => console.error("Audit log write failed:", error.message));
    });
  }
  next();
}

router.get("/audit", safe(async (req, res) => {
  if (req.inventoryUser.role !== "admin") return res.status(403).json({ message: "Admin access required" });
  const page = Number(req.query.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) return res.status(400).json({ message: "Invalid page" });
  const search = String(req.query.search || "").slice(0, 100);
  const like = "%" + search + "%";
  const [rows] = await db.execute(
    "SELECT * FROM audit_logs WHERE actor LIKE ? OR action LIKE ? OR target LIKE ? ORDER BY id DESC LIMIT 51 OFFSET ?",
    [like, like, like, (page - 1) * 50]
  );
  res.json({ records: rows.slice(0, 50), hasMore: rows.length > 50 });
}));

module.exports = { router, logAudit, auditMiddleware };
