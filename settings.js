const express = require("express");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const db = require("./db");
const { safe, transaction, problem } = require("./orders");
const router = express.Router();

async function getSettings(conn = db) {
  const [rows] = await conn.execute("SELECT * FROM app_settings WHERE id = 1");
  if (!rows.length) throw problem(500, "Run database/migrations/stage13.sql before starting the application");
  return rows[0];
}

function textField(value, name, max, required = false) {
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) throw problem(400, "Invalid " + name);
  return value.trim();
}

function integer(value, min, max, name) {
  if (!["string", "number"].includes(typeof value) || !/^\d+$/.test(String(value)) || !Number.isInteger(Number(value)) || Number(value) < min || Number(value) > max) throw problem(400, "Invalid " + name);
  return Number(value);
}

function validatedLogo(value) {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 140000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) throw problem(400, "Use a PNG or JPEG logo under 100 KB");
  const bytes = Buffer.from(value.split(",")[1], "base64");
  const png = value.startsWith("data:image/png;") && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg = value.startsWith("data:image/jpeg;") && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (bytes.length > 102400 || (!png && !jpeg)) throw problem(400, "Invalid logo image");
  return value;
}

router.get("/settings", safe(async (req, res) => res.json(await getSettings())));

router.put("/settings", safe(async (req, res) => {
  if (req.inventoryUser.role !== "admin") throw problem(403, "Admin access required");
  const b = req.body || {};
  const name = textField(b.company_name, "company name", 100, true);
  const address = textField(b.address, "address", 500);
  const email = textField(b.email, "email", 150);
  const phone = textField(b.phone, "phone", 30);
  const footer = textField(b.invoice_footer, "invoice footer", 500);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw problem(400, "Invalid email");
  if (phone && !/^[+\d().\s-]{3,30}$/.test(phone)) throw problem(400, "Invalid phone number");
  const stock = integer(b.low_stock_limit, 1, 1000000, "low stock threshold");
  const days = integer(b.reminder_days, 0, 365, "payment reminder days");
  const logo = validatedLogo(b.logo);
  await db.execute("UPDATE app_settings SET company_name=?, address=?, email=?, phone=?, logo=?, invoice_footer=?, low_stock_limit=?, reminder_days=? WHERE id=1",
    [name,address,email,phone,logo,footer,stock,days]);
  res.json({ message: "Settings saved", settings: await getSettings() });
}));

router.post("/profile/password", rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, message: { message: "Too many password attempts. Try again later." } }), safe(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== "string" || Buffer.byteLength(currentPassword,"utf8") > 72 ||
      typeof newPassword !== "string" || newPassword.length < 12 || Buffer.byteLength(newPassword,"utf8") > 72 || currentPassword === newPassword) {
    throw problem(400, "Enter your current password and a different new password (12+ characters, at most 72 UTF-8 bytes)");
  }
  const id = req.inventoryUser.id;
  await transaction(async conn => {
    const [rows] = await conn.execute("SELECT password, session_version FROM users WHERE id = ? FOR UPDATE", [id]);
    if (!rows.length || Number(rows[0].session_version) !== Number(req.session.accountVersion)) throw problem(409, "Account changed. Sign in again.");
    if (!await bcrypt.compare(currentPassword, rows[0].password)) throw problem(400, "Current password is incorrect");
    const hash = await bcrypt.hash(newPassword, 12);
    await conn.execute("UPDATE users SET password = ?, session_version = session_version + 1 WHERE id = ?", [hash, id]);
  });
  // The version change revokes ALL sessions, including this one.
  await new Promise(resolve => req.session.destroy(() => resolve()));
  res.clearCookie("stockflow.sid", { path: "/" });
  res.json({ message: "Password changed. Sign in again using your new password." });
}));

module.exports = { router, getSettings };
