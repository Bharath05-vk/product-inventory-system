const express = require("express");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const db = require("./db");

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: { message: "Too many attempts. Please try again later." }
});

router.post("/signup", authLimiter, async (req, res) => {
  try {
    if (process.env.NODE_ENV === "production" && process.env.ENABLE_SIGNUP !== "true") {
      return res.status(403).json({ message: "Online signup is disabled. Ask your administrator to create an account." });
    }
    const { username, password, role, inviteCode } = req.body || {};
    if (
      typeof username !== "string" ||
      username.trim().length < 3 || username.trim().length > 50 ||
      typeof password !== "string" ||
      password.length < 12 || Buffer.byteLength(password, "utf8") > 72
    ) return res.status(400).json({ message: "Enter a valid username and password" });
    if (role !== "admin" && role !== "staff") return res.status(400).json({ message: "Invalid role" });
    const correctCode = role === "admin" ? process.env.ADMIN_SIGNUP_CODE : process.env.STAFF_SIGNUP_CODE;
    if (!correctCode || inviteCode !== correctCode) return res.status(403).json({ message: "Invalid signup code" });
    const hashedPassword = await bcrypt.hash(password, 12);
    await db.execute("INSERT INTO users (username, password, role) VALUES (?, ?, ?)", [username.trim(), hashedPassword, role]);
    res.status(201).json({ message: "Account created successfully" });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "Username already exists" });
    console.error(error.message);
    res.status(500).json({ message: "Signup failed" });
  }
});

router.post("/login", authLimiter, async (req, res) => {
  try {
    const { username, password, role } = req.body || {};
    if (
      typeof username !== "string" || typeof password !== "string" ||
      Buffer.byteLength(password, "utf8") > 72
    ) return res.status(400).json({ message: "Invalid login details" });
    const [rows] = await db.execute("SELECT * FROM users WHERE username = ?", [username.trim()]);
    if (rows.length === 0) return res.status(401).json({ message: "Invalid login details" });
    const user = rows[0];
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword || user.role !== role) return res.status(401).json({ message: "Invalid login details" });
    req.session.regenerate(error => {
      if (error) return res.status(500).json({ message: "Unable to create session" });
      req.session.user = { id: user.id, username: user.username, role: user.role };
      // NEW: a role or password change increments this version in MySQL.
      req.session.accountVersion = user.session_version;
      req.session.save(error => {
        if (error) return res.status(500).json({ message: "Unable to save session" });
        res.json({ success: true, user: req.session.user });
      });
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: "Login failed" });
  }
});

router.get("/me", (req, res) => {
  res.json({ user: req.session.user || null });
});

router.post("/logout", (req, res) => {
  req.session.destroy(error => {
    if (error) return res.status(500).json({ message: "Logout failed" });
    res.clearCookie("stockflow.sid", {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict"
    });
    res.json({ message: "Logged out successfully" });
  });
});

function requireLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ message: "Please login first" });
  next();
}

function requireAdmin(req, res, next) {
  if (req.session.user?.role !== "admin") return res.status(403).json({ message: "Admin access required" });
  next();
}

module.exports = { router, requireLogin, requireAdmin };
