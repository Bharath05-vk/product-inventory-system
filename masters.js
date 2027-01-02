// Customer, supplier and configurable tax rate master records.
const express = require("express");
const db = require("./db");
const { problem } = require("./orders");

const router = express.Router();

function safe(handler) {
  return async (req, res) => {
    try { await handler(req, res); }
    catch (error) {
      if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "A record with this name already exists" });
      if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
        return res.status(409).json({ message: "This record is linked to order history and cannot be deleted" });
      }
      if (!error.status) console.error(error.message);
      res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to process master record" });
    }
  };
}

function admin(req) {
  if (req.inventoryUser.role !== "admin") throw problem(403, "Admin access required");
}

function id(value) {
  const result = Number(value);
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(result) || result < 1 || result > 2147483647) throw problem(400, "Invalid record ID");
  return result;
}

function partnerType(value) {
  if (!["customer", "supplier"].includes(value)) throw problem(400, "Invalid partner type");
  return value;
}

function field(value, label, max, required = false) {
  if (value === undefined && !required) return "";
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) throw problem(400, "Invalid " + label);
  return value.trim();
}

function partnerData(body) {
  const data = body || {};
  const name = field(data.name, "name", 100, true);
  const phone = field(data.phone, "phone", 30);
  const email = field(data.email, "email", 150);
  const address = field(data.address, "address", 500);
  if (phone && !/^[+\d().\s-]{3,30}$/.test(phone)) throw problem(400, "Invalid phone number");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw problem(400, "Invalid email address");
  return [name, phone, email, address];
}

router.get("/partners", safe(async (req, res) => {
  const type = partnerType(req.query.type);
  const [rows] = await db.execute(
    `SELECT p.*, (SELECT COUNT(*) FROM inventory_orders o WHERE o.partner_id = p.id) AS order_count
     FROM business_partners p WHERE p.partner_type = ? ORDER BY p.name`, [type]
  );
  res.json(rows);
}));

router.get("/partners/:id/orders", safe(async (req, res) => {
  const partnerId = id(req.params.id);
  const [found] = await db.execute("SELECT id FROM business_partners WHERE id = ?", [partnerId]);
  if (!found.length) throw problem(404, "Partner not found");
  const [rows] = await db.execute(
    "SELECT *, order_total - returned_subtotal - returned_tax - paid_amount + refunded_amount AS outstanding FROM inventory_orders WHERE partner_id = ? ORDER BY id DESC", [partnerId]
  );
  res.json(rows);
}));

router.post("/partners", safe(async (req, res) => {
  admin(req);
  const type = partnerType(req.body?.type);
  const [result] = await db.execute("INSERT INTO business_partners (partner_type, name, phone, email, address) VALUES (?, ?, ?, ?, ?)", [type, ...partnerData(req.body)]);
  res.status(201).json({ id: result.insertId, message: "Contact added" });
}));

router.put("/partners/:id", safe(async (req, res) => {
  admin(req);
  const [result] = await db.execute("UPDATE business_partners SET name = ?, phone = ?, email = ?, address = ? WHERE id = ?", [...partnerData(req.body), id(req.params.id)]);
  if (!result.affectedRows) throw problem(404, "Contact not found");
  res.json({ message: "Contact updated" });
}));

router.delete("/partners/:id", safe(async (req, res) => {
  admin(req);
  const [result] = await db.execute("DELETE FROM business_partners WHERE id = ?", [id(req.params.id)]);
  if (!result.affectedRows) throw problem(404, "Contact not found");
  res.json({ message: "Contact deleted" });
}));

function taxData(body) {
  const name = field(body?.name, "tax name", 100, true);
  const rate = body?.rate;
  if (!["number", "string"].includes(typeof rate) || !/^\d+(\.\d{1,2})?$/.test(String(rate)) || Number(rate) > 100) {
    throw problem(400, "Tax rate must be 0–100% with at most two decimal places");
  }
  return [name, Number(rate).toFixed(2)];
}

router.get("/taxes", safe(async (req, res) => {
  const [rows] = await db.query("SELECT id, name, rate FROM tax_rates ORDER BY name");
  res.json(rows);
}));

router.post("/taxes", safe(async (req, res) => {
  admin(req);
  const [result] = await db.execute("INSERT INTO tax_rates (name, rate) VALUES (?, ?)", taxData(req.body));
  res.status(201).json({ id: result.insertId, message: "Tax rate added" });
}));

router.put("/taxes/:id", safe(async (req, res) => {
  admin(req);
  const [result] = await db.execute("UPDATE tax_rates SET name = ?, rate = ? WHERE id = ?", [...taxData(req.body), id(req.params.id)]);
  if (!result.affectedRows) throw problem(404, "Tax rate not found");
  res.json({ message: "Tax rate updated" });
}));

router.delete("/taxes/:id", safe(async (req, res) => {
  admin(req);
  const [result] = await db.execute("DELETE FROM tax_rates WHERE id = ?", [id(req.params.id)]);
  if (!result.affectedRows) throw problem(404, "Tax rate not found");
  res.json({ message: "Tax rate deleted. Historical order amounts are unchanged." });
}));

module.exports = { router };
