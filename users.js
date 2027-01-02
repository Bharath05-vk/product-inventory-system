// Account administration. auth.js continues to handle login/signup.
const express = require("express");
const db = require("./db");
const bcrypt = require("bcryptjs");
const { transaction, problem } = require("./orders");

const router = express.Router();

function expire(req, res) {
  req.session.destroy(() => {});
  res.clearCookie("stockflow.sid", { path: "/" });
  return res.status(401).json({ message: "Your account or access changed. Please login again." });
}

// Check the database on every protected request, not just at login.
async function requireCurrentUser(req, res, next) {
  const identity = req.session?.user;
  if (!identity?.id) return res.status(401).json({ message: "Please login first" });
  try {
    const [rows] = await db.execute(
      "SELECT id, username, role, session_version FROM users WHERE id = ?", [identity.id]
    );
    const current = rows[0];
    if (!current || !["admin", "staff"].includes(current.role) || current.role !== identity.role ||
        current.username !== identity.username ||
        Number(current.session_version) !== Number(req.session.accountVersion)) return expire(req, res);
    req.inventoryUser = current;
    next();
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: "Unable to verify user account" });
  }
}

function requireCurrentAdmin(req, res, next) {
  if (req.inventoryUser?.role !== "admin") return res.status(403).json({ message: "Admin access required" });
  next();
}

function safe(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "Username already exists" });
      if (error.code === "ER_ROW_IS_REFERENCED_2") return res.status(409).json({ message: "This account is referenced by other records" });
      if (!error.status) console.error(error.message);
      res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to manage account" });
    }
  };
}

// Prevent two administrators editing each other concurrently from removing all admins.
async function lockAccounts(conn, req) {
  const [rows] = await conn.query("SELECT id, username, role, session_version FROM users ORDER BY id FOR UPDATE");
  const current = rows.find(u => Number(u.id) === Number(req.inventoryUser.id));
  if (!current || current.role !== "admin" || Number(current.session_version) !== Number(req.session.accountVersion)) throw problem(403, "Admin access required");
  return rows;
}

function targetAccount(rows, req) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) throw problem(400, "Invalid user ID");
  const target = rows.find(u => Number(u.id) === id);
  if (!target) throw problem(404, "User not found");
  if (id === Number(req.inventoryUser.id)) throw problem(400, "You cannot change or delete your own account");
  return target;
}

router.get("/users", safe(async (req, res) => {
  const [rows] = await db.query("SELECT id, username, role FROM users ORDER BY username");
  res.json(rows.map(u => ({ ...u, isCurrent: Number(u.id) === Number(req.inventoryUser.id) })));
}));

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    throw problem(400, "Password must be at least 12 characters and at most 72 UTF-8 bytes");
  }
}

// Admin creates an account using the same bcrypt algorithm as signup.
router.post("/users", safe(async (req, res) => {
  const { username, password, role } = req.body || {};
  if (typeof username !== "string" || username.trim().length < 3 || username.trim().length > 50) {
    throw problem(400, "Username must contain 3 to 50 characters");
  }
  if (!["admin", "staff"].includes(role)) throw problem(400, "Invalid role");
  validatePassword(password);
  const hash = await bcrypt.hash(password, 12);
  await transaction(async conn => {
    await lockAccounts(conn, req);
    await conn.execute("INSERT INTO users (username, password, role) VALUES (?, ?, ?)", [username.trim(), hash, role]);
  });
  res.status(201).json({ message: "User created successfully" });
}));

// Reset other users' passwords; never return the stored hash.
router.post("/users/:id/password", safe(async (req, res) => {
  validatePassword(req.body?.password);
  const hash = await bcrypt.hash(req.body.password, 12);
  await transaction(async conn => {
    const rows = await lockAccounts(conn, req);
    const target = targetAccount(rows, req);
    await conn.execute("UPDATE users SET password = ?, session_version = session_version + 1 WHERE id = ?", [hash, target.id]);
  });
  res.json({ message: "Password reset; previous sessions revoked" });
}));

// Change role and revoke previous sessions.
router.put("/users/:id", safe(async (req, res) => {
  const role = req.body?.role;
  if (!["admin", "staff"].includes(role)) throw problem(400, "Invalid role");
  await transaction(async conn => {
    const rows = await lockAccounts(conn, req);
    const target = targetAccount(rows, req);
    await conn.execute("UPDATE users SET role = ?, session_version = session_version + 1 WHERE id = ?", [role, target.id]);
  });
  res.json({ message: "User role updated" });
}));

router.delete("/users/:id", safe(async (req, res) => {
  await transaction(async conn => {
    const rows = await lockAccounts(conn, req);
    const target = targetAccount(rows, req);
    await conn.execute("DELETE FROM notification_reads WHERE user_id = ?", [target.id]);
    await conn.execute("DELETE FROM users WHERE id = ?", [target.id]);
  });
  res.json({ message: "User deleted" });
}));

module.exports = { router, requireCurrentUser, requireCurrentAdmin };
