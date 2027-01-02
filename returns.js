const express = require("express");
const db = require("./db");
const { transaction, movement, problem, safe, cents, money, idValue, actor } = require("./orders");
const { logAudit } = require("./audit");
const router = express.Router();

// Compute credit from ORIGINAL sale/purchase unit prices, not current catalog prices.
// Tax is cumulative, to ensure a sequence of partial returns credits exactly the
// original tax (including rounding) when every item has been returned.
function calculateReturn(order, items, request) {
  const cancellation = request.action === "cancel";
  if (!["return", "cancel"].includes(request.action)) throw problem(400, "Invalid return action");
  if (["cancelled", "returned"].includes(order.order_status)) throw problem(409, "This order is already closed");
  if (cancellation && order.order_status !== "completed") throw problem(409, "Use a return for the remaining items of a partially returned order");
  const requested = new Map();
  if (cancellation) {
    for (const item of items) requested.set(Number(item.id), Number(item.quantity));
  } else {
    if (!Array.isArray(request.items) || !request.items.length || request.items.length > 50) throw problem(400, "Choose at least one item");
    for (const item of request.items) {
      const id = idValue(item?.itemId);
      if (requested.has(id)) throw problem(400, "Duplicate return item");
      requested.set(id, idValue(item.quantity));
    }
  }
  const selected = [];
  let subtotal = 0;
  let full = true;
  for (const item of items) {
    const remaining = Number(item.quantity) - Number(item.returned_quantity);
    const qty = requested.get(Number(item.id)) || 0;
    if (qty > remaining) throw problem(409, "Return exceeds remaining quantity for " + item.product_name);
    if (qty !== remaining) full = false;
    if (qty) {
      if (!item.product_id) throw problem(409, "The original product was deleted: " + item.product_name);
      selected.push({ ...item, qty });
      subtotal += cents(item.unit_price) * qty;
      requested.delete(Number(item.id));
    }
  }
  if (requested.size || !selected.length) throw problem(400, "Invalid order items");
  const previousSubtotal = cents(order.returned_subtotal);
  const previousTax = cents(order.returned_tax);
  const newSubtotal = previousSubtotal + subtotal;
  const originalTax = cents(order.tax_amount);
  const newTax = full ? originalTax : Math.min(originalTax, Number((BigInt(newSubtotal) * BigInt(cents(order.tax_rate, 10000)) + 5000n) / 10000n));
  const tax = newTax - previousTax;
  const netTotal = cents(order.order_total) - newSubtotal - newTax;
  const netPaidBefore = cents(order.paid_amount) - cents(order.refunded_amount);
  const refund = Math.max(0, netPaidBefore - netTotal);
  if (tax < 0 || netTotal < 0) throw problem(409, "Historical order totals need review");
  return {
    selected, subtotal, tax, refund, newSubtotal, newTax, netTotal,
    netPaid: netPaidBefore - refund,
    status: cancellation ? "cancelled" : full ? "returned" : "partially_returned"
  };
}

function admin(req) {
  if (req.inventoryUser.role !== "admin") throw problem(403, "Admin access required");
}

async function readOrder(conn, id, lock = false) {
  const [orders] = await conn.execute("SELECT * FROM inventory_orders WHERE id = ?" + (lock ? " FOR UPDATE" : ""), [id]);
  if (!orders.length) throw problem(404, "Order not found");
  const [items] = await conn.execute("SELECT * FROM inventory_order_items WHERE order_id = ? ORDER BY id" + (lock ? " FOR UPDATE" : ""), [id]);
  return { order: orders[0], items };
}

function quote(result) {
  return { subtotal: money(result.subtotal), tax: money(result.tax), credit: money(result.subtotal + result.tax),
    refund: money(result.refund), netTotal: money(result.netTotal), netPaid: money(result.netPaid), status: result.status };
}

// Preview is not trusted at save time; recomputation happens under database locks.
router.post("/orders/:id/returns/preview", safe(async (req, res) => {
  admin(req);
  const { order, items } = await readOrder(db, idValue(req.params.id));
  res.json(quote(calculateReturn(order, items, req.body || {})));
}));

router.post("/orders/:id/returns", safe(async (req, res) => {
  admin(req);
  const id = idValue(req.params.id);
  const body = req.body || {};
  if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.trim().length > 500) throw problem(400, "A reason of 1–500 characters is required");
  const result = await transaction(async conn => {
    const { order, items } = await readOrder(conn, id, true);
    const r = calculateReturn(order, items, body);
    if (cents(body.expectedCredit) !== r.subtotal + r.tax || cents(body.expectedRefund) !== r.refund) {
      throw problem(409, "Order amounts changed. Preview again before saving.");
    }
    if (r.refund > 0 && body.refundConfirmed !== true) throw problem(400, "Confirm that the refund has been settled outside StockFlow");
    const locks = [];
    for (const line of [...r.selected].sort((a,b)=>a.product_id-b.product_id)) {
      const [products] = await conn.execute("SELECT id, name, quantity FROM products WHERE id = ? FOR UPDATE", [line.product_id]);
      const product = products[0];
      if (!product) throw problem(409, "Original product is unavailable");
      const change = order.order_type === "purchase" ? -line.qty : line.qty;
      const after = Number(product.quantity) + change;
      if (after < 0 || after > 2147483647) throw problem(409, "Cannot reverse stock for " + product.name + ": insufficient stock or stock limit exceeded");
      locks.push({ line, product, change, after });
    }
    const [saved] = await conn.execute(
      "INSERT INTO order_returns (order_id, action_type, reason, subtotal, tax_amount, refund_amount, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [id, body.action, body.reason.trim(), money(r.subtotal), money(r.tax), money(r.refund), actor(req)]
    );
    for (const { line, product, change, after } of locks) {
      await conn.execute("INSERT INTO order_return_items (return_id, order_item_id, quantity) VALUES (?, ?, ?)", [saved.insertId, line.id, line.qty]);
      await conn.execute("UPDATE inventory_order_items SET returned_quantity = returned_quantity + ? WHERE id = ?", [line.qty, line.id]);
      await conn.execute("UPDATE products SET quantity = ? WHERE id = ?", [after, product.id]);
      await movement(conn, { productId: product.id, productName: product.name, type: order.order_type + "_" + (body.action === "cancel" ? "cancel" : "return"), change, after, orderId: id, actor: actor(req) });
    }
    await conn.execute("UPDATE inventory_orders SET returned_subtotal = ?, returned_tax = ?, refunded_amount = refunded_amount + ?, order_status = ? WHERE id = ?",
      [money(r.newSubtotal), money(r.newTax), money(r.refund), r.status, id]);
    await logAudit(conn, req.inventoryUser, body.action === "cancel" ? "Cancel order" : "Return products", "Order #" + id + ", reversal #" + saved.insertId);
    return { id: saved.insertId, ...quote(r) };
  });
  require("./email-automation").afterOrder(id);
  res.status(201).json({ ...result, message: "Stock and order balances updated" });
}));

router.get("/returns", safe(async (req, res) => {
  const [rows] = await db.query(
    "SELECT r.*, o.order_type, o.party_name FROM order_returns r JOIN inventory_orders o ON o.id = r.order_id ORDER BY r.id DESC"
  );
  res.json(rows);
}));

module.exports = { router, calculateReturn };
