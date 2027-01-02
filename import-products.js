// CSV import: server-side preview and all-or-nothing insert with stock history.
const express = require("express");
const db = require("./db");
const { transaction, movement, problem } = require("./orders");

const router = express.Router();
const MAX_BYTES = 128 * 1024;
const MAX_ROWS = 500;

// Accept comma-separated CSV with quoted fields, escaped double quotes, BOM and CRLF.
function parseCSV(text) {
  if (typeof text !== "string" || Buffer.byteLength(text, "utf8") > MAX_BYTES) {
    throw problem(400, "Select a CSV file no larger than 128 KB");
  }
  text = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", quoted = false, closed = false;
  function finishCell() { row.push(cell); cell = ""; closed = false; }
  function finishRow() {
    finishCell();
    if (row.some(value => value.trim() !== "")) rows.push(row);
    row = [];
    if (rows.length > MAX_ROWS + 1) throw problem(400, "At most 500 product rows per file");
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; closed = true; }
      } else cell += char;
    } else if (char === ",") finishCell();
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      finishRow();
    } else if (closed) throw problem(400, "Unexpected text after a quoted CSV field");
    else if (char === '"') {
      if (cell !== "") throw problem(400, "Unexpected quote in CSV field");
      quoted = true;
    } else cell += char;
  }
  if (quoted) throw problem(400, "Unclosed quoted CSV field");
  if (cell !== "" || row.length || closed) finishRow();
  if (rows.length < 2) throw problem(400, "CSV must contain a header and at least one product");
  const headers = rows.shift().map(col => col.trim().toLowerCase());
  const expected = ["name", "category", "price", "quantity"];
  if (new Set(headers).size !== headers.length || expected.some(col => !headers.includes(col)) ||
      headers.some(col => ![...expected, "id"].includes(col))) {
    throw problem(400, "Required CSV headers: Name, Category, Price, Quantity (optional ID is ignored)");
  }
  return rows.map((values, i) => ({
    row: i + 2,
    invalidWidth: values.length !== headers.length,
    ...Object.fromEntries(expected.map(col => [col, (values[headers.indexOf(col)] || "").trim()]))
  }));
}

// Case-insensitive duplicate matching, including standard accented variants.
const key = value => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
const productKey = (name, category) => JSON.stringify([key(name), key(category)]);

async function validateRows(conn, text, lock = false) {
  const rows = parseCSV(text);
  const [categories] = await conn.query("SELECT name FROM categories" + (lock ? " FOR UPDATE" : ""));
  const [existing] = await conn.query("SELECT name, category FROM products" + (lock ? " FOR UPDATE" : ""));
  const categoryMap = new Map(categories.map(c => [key(c.name), c.name]));
  const used = new Set(existing.map(p => productKey(p.name, p.category)));
  return rows.map(row => {
    const errors = [];
    if (row.invalidWidth) errors.push("Wrong number of columns");
    if (!row.name || row.name.length > 15 || /[\r\n\u0000]/.test(row.name)) errors.push("Product name must be 1–15 characters, single line");
    const category = categoryMap.get(key(row.category));
    if (!category) errors.push("Category does not exist");
    if (!/^\d+(\.\d{1,2})?$/.test(row.price) || Number(row.price) > 99999999.99) errors.push("Invalid price");
    if (!/^\d+$/.test(row.quantity) || Number(row.quantity) > 2147483647) errors.push("Invalid quantity");
    if (row.name && category) {
      const k = productKey(row.name, category);
      if (used.has(k)) errors.push("Duplicate name and category");
      used.add(k);
    }
    return { row: row.row, name: row.name, category: category || row.category, price: row.price, quantity: row.quantity, errors };
  });
}

function safe(handler) {
  return async (req, res) => {
    try {
      if (req.inventoryUser.role !== "admin") throw problem(403, "Admin access required");
      await handler(req, res);
    } catch (error) {
      if (!error.status) console.error(error.message);
      res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to import products. No partial import is saved." });
    }
  };
}

router.post("/import/products/preview", safe(async (req, res) => {
  const rows = await validateRows(db, req.body?.csv);
  res.json({ rows, valid: rows.filter(row => !row.errors.length).length });
}));

router.post("/import/products", safe(async (req, res) => {
  const count = await transaction(async conn => {
    const rows = await validateRows(conn, req.body?.csv, true);
    if (rows.some(row => row.errors.length)) throw problem(409, "CSV contains invalid or duplicate products. Run preview again and correct the rows.");
    for (const row of rows) {
      const quantity = Number(row.quantity);
      const [result] = await conn.execute("INSERT INTO products (name, category, price, quantity) VALUES (?, ?, ?, ?)",
        [row.name, row.category, Number(row.price).toFixed(2), quantity]);
      if (quantity > 0) await movement(conn, {
        productId: result.insertId, productName: row.name, type: "opening", change: quantity, after: quantity, actor: req.inventoryUser.username
      });
    }
    return rows.length;
  });
  res.status(201).json({ imported: count, message: count + " products imported successfully" });
}));

module.exports = { router, parseCSV, validateRows };
