const express = require("express");
const crypto = require("crypto");
const db = require("./db");
const { safe, problem } = require("./orders");
const { getSettings } = require("./settings");
const router = express.Router();

function alertKey(...parts) {
  return crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

// Alerts reflect live stock and open balances. They are not fabricated events.
// Read state is stored independently for each user and the observed alert value.
async function currentAlerts(userId) {
  const settings = await getSettings();
  const [products] = await db.execute("SELECT id, name, quantity FROM products WHERE quantity <= ? ORDER BY quantity, id", [settings.low_stock_limit]);
  const [orders] = await db.execute(
    "SELECT id, order_type, party_name, order_total - returned_subtotal - returned_tax - paid_amount + refunded_amount AS outstanding FROM inventory_orders WHERE order_total - returned_subtotal - returned_tax - paid_amount + refunded_amount > 0 AND TIMESTAMPDIFF(DAY, created_at, NOW()) >= ? ORDER BY id DESC",
    [settings.reminder_days]
  );
  const [reads] = await db.execute("SELECT alert_key FROM notification_reads WHERE user_id = ?", [userId]);
  const readKeys = new Set(reads.map(row => row.alert_key));
  const alerts = [
    ...products.map(p => ({
      key: alertKey("stock",p.id,p.quantity,settings.low_stock_limit), type: Number(p.quantity) === 0 ? "out" : "low",
      title: p.name, quantity: Number(p.quantity), productId: p.id
    })),
    ...orders.map(o => ({
      key: alertKey("payment",o.id,o.outstanding,settings.reminder_days), type: "payment",
      title: o.party_name, orderId: o.id, orderType: o.order_type, outstanding: o.outstanding
    }))
  ];
  return alerts.map(a => ({ ...a, read: readKeys.has(a.key) }));
}

router.get("/notifications", safe(async (req, res) => {
  const alerts = await currentAlerts(req.inventoryUser.id);
  res.json({ alerts, unread: alerts.filter(a => !a.read).length });
}));

router.post("/notifications/read", safe(async (req, res) => {
  const alerts = await currentAlerts(req.inventoryUser.id);
  const key = req.body?.key;
  const selected = key === "all" ? alerts : alerts.filter(a => a.key === key);
  if (key !== "all" && !selected.length) throw problem(409, "Alert changed. Refresh notifications.");
  // Batch inserts avoid one SQL request for every alert.
  for (let i = 0; i < selected.length; i += 250) {
    const group = selected.slice(i,i+250);
    await db.execute("INSERT IGNORE INTO notification_reads (user_id, alert_key) VALUES " + group.map(()=>"(?, ?)").join(","),
      group.flatMap(a=>[req.inventoryUser.id,a.key]));
  }
  res.json({ message: "Notifications marked read" });
}));

module.exports = { router, currentAlerts };
