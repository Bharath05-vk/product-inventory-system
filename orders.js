// Purchase, sale, payment and transaction report API routes.
const express = require("express");
const db = require("./db");

const router = express.Router();
const MAX_QTY = 2147483647;
const MAX_TOTAL_CENTS = 99999999999999; // DECIMAL(14,2)

function problem(status, message) {
  return Object.assign(new Error(message), { status });
}

function idValue(value) {
  const id = Number(value);
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(id) || id < 1 || id > MAX_QTY) {
    throw problem(400, "Invalid ID");
  }
  return id;
}

function cents(value, max = MAX_TOTAL_CENTS) {
  if (!["number", "string"].includes(typeof value) || !/^\d+(\.\d{1,2})?$/.test(String(value))) {
    throw problem(400, "Enter a non-negative amount with at most two decimal places");
  }
  const parts = String(value).split(".");
  const result = Number(parts[0]) * 100 + Number((parts[1] || "").padEnd(2, "0"));
  if (!Number.isSafeInteger(result) || result > max) throw problem(400, "Amount is too large");
  return result;
}

function money(value) {
  return (value / 100).toFixed(2);
}

function actor(req) {
  return req.inventoryUser.username;
}

// Every stock operation is committed together or rolled back together.
async function transaction(action) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const result = await action(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

function safe(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (!error.status) console.error(error.message);
      res.status(error.status || 500).json({
        message: error.status ? error.message : "Unable to process transaction. Please try again."
      });
    }
  };
}

async function movement(conn, data) {
  await conn.execute(
    `INSERT INTO stock_movements
       (product_id, product_name, movement_type, quantity_change, quantity_after, order_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [data.productId, data.productName, data.type, data.change, data.after, data.orderId || null, data.actor]
  );
}

// Lists use historical snapshots, not today's product price/name.
router.get("/orders", safe(async (req, res) => {
  const type = req.query.type;
  if (type && !["purchase", "sale"].includes(type)) throw problem(400, "Invalid order type");
  const [rows] = await db.execute(
    `SELECT o.*, (o.order_total - o.returned_subtotal - o.returned_tax - o.paid_amount + o.refunded_amount) AS outstanding,
       (SELECT COUNT(*) FROM inventory_order_items i WHERE i.order_id = o.id) AS item_count
       FROM inventory_orders o
       ${type ? "WHERE o.order_type = ?" : ""}
       ORDER BY o.id DESC`, type ? [type] : []
  );
  res.json(rows);
}));

router.get("/orders/:id", safe(async (req, res) => {
  const id = idValue(req.params.id);
  const [orders] = await db.execute("SELECT *, order_total - returned_subtotal - returned_tax - paid_amount + refunded_amount AS outstanding FROM inventory_orders WHERE id = ?", [id]);
  if (!orders.length) throw problem(404, "Order not found");
  const [items] = await db.execute("SELECT * FROM inventory_order_items WHERE order_id = ? ORDER BY id", [id]);
  const [payments] = await db.execute("SELECT * FROM inventory_payments WHERE order_id = ? ORDER BY id", [id]);
  const [returns] = await db.execute("SELECT * FROM order_returns WHERE order_id = ? ORDER BY id", [id]);
  const [returnItems] = await db.execute(
    "SELECT ri.*, i.product_name FROM order_return_items ri JOIN order_returns r ON r.id = ri.return_id JOIN inventory_order_items i ON i.id = ri.order_item_id WHERE r.order_id = ? ORDER BY ri.id", [id]);
  const [partners] = await db.execute("SELECT phone, email, address FROM business_partners WHERE id = ?", [orders[0].partner_id]);
  res.json({ ...orders[0], items, payments, returns: returns.map(r => ({ ...r, items: returnItems.filter(i => i.return_id === r.id) })), contact: partners[0] || {} });
}));

router.post("/orders", safe(async (req, res) => {
  const { type, partnerId, taxId, expectedTaxRate, items, paid } = req.body || {};
  if (!["purchase", "sale"].includes(type)) throw problem(400, "Invalid order type");
  const partner = idValue(partnerId);
  const tax = taxId === null || taxId === undefined || taxId === "" ? null : idValue(taxId);
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) throw problem(400, "Add between 1 and 50 product lines");
  const used = new Set();
  let total = 0;
  const lines = items.map(item => {
    if (!item || typeof item !== "object") throw problem(400, "Invalid product line");
    const productId = idValue(item.productId);
    if (used.has(productId)) throw problem(400, "Use each product only once per order");
    used.add(productId);
    const quantity = idValue(item.quantity);
    const price = cents(item.unitPrice, 9999999999);
    const lineTotal = price * quantity;
    if (!Number.isSafeInteger(lineTotal) || lineTotal > MAX_TOTAL_CENTS - total) throw problem(400, "Order total is too large");
    total += lineTotal;
    return { productId, quantity, price, lineTotal };
  }).sort((a, b) => a.productId - b.productId);
  const paidCents = cents(paid);


  const id = await transaction(async conn => {
    const [partners] = await conn.execute("SELECT id, name FROM business_partners WHERE id = ? AND partner_type = ? FOR UPDATE",
      [partner, type === "purchase" ? "supplier" : "customer"]);
    if (!partners.length) throw problem(400, "Select an existing " + (type === "purchase" ? "supplier" : "customer"));
    let taxName = "";
    let rate = 0;
    if (tax !== null) {
      const [taxes] = await conn.execute("SELECT id, name, rate FROM tax_rates WHERE id = ? FOR UPDATE", [tax]);
      if (!taxes.length) throw problem(409, "Tax rate no longer exists. Refresh and choose again.");
      taxName = taxes[0].name;
      rate = cents(taxes[0].rate, 10000);
      if (cents(expectedTaxRate, 10000) !== rate) throw problem(409, "Tax rate changed. Refresh and review the order.");
    }
    // Rate is hundredths of a percent. Round the tax to the nearest paisa.
    const subtotal = total;
    const taxAmount = Number((BigInt(subtotal) * BigInt(rate) + 5000n) / 10000n);
    const grandTotal = subtotal + taxAmount;
    if (!Number.isSafeInteger(grandTotal) || grandTotal > MAX_TOTAL_CENTS) throw problem(400, "Order total including tax is too large");
    if (paidCents > grandTotal) throw problem(400, "Paid amount cannot exceed order total");
    const locked = [];
    // Always lock product rows in ID order to reduce deadlocks.
    for (const line of lines) {
      const [rows] = await conn.execute("SELECT id, name, category, quantity FROM products WHERE id = ? FOR UPDATE", [line.productId]);
      if (!rows.length) throw problem(404, "A selected product no longer exists");
      const product = rows[0];
      const change = type === "purchase" ? line.quantity : -line.quantity;
      const after = Number(product.quantity) + change;
      if (after < 0) throw problem(409, "Insufficient stock for " + product.name);
      if (after > MAX_QTY) throw problem(400, "Stock limit exceeded for " + product.name);
      locked.push({ ...line, product, change, after });
    }

    const [result] = await conn.execute(
      "INSERT INTO inventory_orders (order_type, party_name, created_by, order_total, paid_amount, partner_id, tax_id, subtotal, tax_name, tax_rate, tax_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [type, partners[0].name, actor(req), money(grandTotal), money(paidCents), partner, tax, money(subtotal), taxName, money(rate), money(taxAmount)]
    );
    const orderId = result.insertId;
    for (const line of locked) {
      await conn.execute(
        "INSERT INTO inventory_order_items (order_id, product_id, product_name, category, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [orderId, line.productId, line.product.name, line.product.category, line.quantity, money(line.price), money(line.lineTotal)]
      );
      await conn.execute("UPDATE products SET quantity = ? WHERE id = ?", [line.after, line.productId]);
      await movement(conn, { productId: line.productId, productName: line.product.name, type, change: line.change, after: line.after, orderId, actor: actor(req) });
    }
    if (paidCents > 0) await conn.execute(
      "INSERT INTO inventory_payments (order_id, amount, recorded_by) VALUES (?, ?, ?)", [orderId, money(paidCents), actor(req)]
    );
    return orderId;
  });

  require("./email-automation").afterOrder(id);
  res.status(201).json({ id, message: type === "purchase" ? "Purchase received and stock increased" : "Sale recorded and stock reduced" });
}));

// Subsequent payments do not change stock. Only admins may record them.
router.post("/orders/:id/payments", safe(async (req, res) => {
  if (req.inventoryUser.role !== "admin") throw problem(403, "Admin access required");
  const id = idValue(req.params.id);
  const amount = cents(req.body?.amount);
  if (!amount) throw problem(400, "Payment must be greater than zero");
  await transaction(async conn => {
    const [rows] = await conn.execute("SELECT order_total, paid_amount, returned_subtotal, returned_tax, refunded_amount, order_status FROM inventory_orders WHERE id = ? FOR UPDATE", [id]);
    if (!rows.length) throw problem(404, "Order not found");
    if (["cancelled", "returned"].includes(rows[0].order_status)) throw problem(409, "This order is closed");
    const total = cents(rows[0].order_total) - cents(rows[0].returned_subtotal) - cents(rows[0].returned_tax);
    const paid = cents(rows[0].paid_amount);
    const netPaid = paid - cents(rows[0].refunded_amount);
    if (amount > total - netPaid) throw problem(400, "Payment exceeds the outstanding balance");
    await conn.execute("UPDATE inventory_orders SET paid_amount = ? WHERE id = ?", [money(paid + amount), id]);
    await conn.execute("INSERT INTO inventory_payments (order_id, amount, recorded_by) VALUES (?, ?, ?)", [id, money(amount), actor(req)]);
  });
  res.json({ message: "Payment recorded" });
}));

router.get("/movements", safe(async (req, res) => {
  const [rows] = await db.query("SELECT * FROM stock_movements ORDER BY id DESC");
  res.json(rows);
}));

module.exports = { router, transaction, movement, problem, safe, idValue, cents, money, actor };
