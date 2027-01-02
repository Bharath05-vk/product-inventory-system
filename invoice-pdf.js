// Small dependency-free PDF generator. PDF standard fonts support Latin text.
// Use INR rather than the rupee symbol; browser Print remains available for other scripts.
const db = require("./db");
const { getSettings } = require("./settings");

function printable(value) {
  return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/₹/g, "INR ").replace(/[^\x20-\x7e]/g, "?");
}
const pdfText = value => printable(value).replace(/[\\()]/g, "\\$&");
const amount = value => "INR " + Number(value || 0).toFixed(2);

function createInvoicePDF(order, items, settings) {
  const title = order.order_type === "sale" ? "SALES INVOICE" : "PURCHASE RECEIPT";
  const reference = (order.order_type === "sale" ? "INV-SO-" : "REC-PO-") + String(order.id).padStart(4, "0");
  const pages = [];
  let lines, y;
  function text(x, value, size = 10, font = "F1") {
    lines.push(`BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfText(value)}) Tj ET`);
  }
  function newPage() {
    lines = ["0.08 0.29 0.31 rg"];
    pages.push(lines);
    y = 800;
    for (const line of printable(settings.company_name).match(/.{1,30}/g) || ["StockFlow"]) { text(40,line,18,"F2"); y-=24; }
    text(40, title + "  " + reference, 14, "F2");
    y -= 25;
    lines.push("0.15 0.20 0.23 rg");
  }
  function row(value, size = 10, font = "F1") {
    // Wrap text rather than allowing it to run off the right edge.
    const width = size <= 10 ? 54 : 44;
    const s = printable(value);
    for (let i = 0; i < Math.max(1, s.length); i += width) {
      if (y < 55) newPage();
      text(40, s.slice(i, i + width), size, font);
      y -= 17;
    }
  }
  function rule() { y -= 5; lines.push(`0.8 0.86 0.86 RG 40 ${y} m 555 ${y} l S`); y -= 15; }
  function headings() {
    text(40, "PRODUCT", 9, "F2"); text(210, "QTY", 9, "F2");
    text(270, "RETURNED", 9, "F2"); text(350, "UNIT PRICE", 9, "F2");
    text(455, "LINE TOTAL", 9, "F2"); y -= 20;
  }
  newPage();
  if (settings.address) row(settings.address);
  row([settings.email, settings.phone].filter(Boolean).join(" | "));
  row("Date: " + new Date(order.created_at).toISOString().slice(0, 10) + "  |  Status: " + order.order_status);
  row((order.order_type === "sale" ? "Customer: " : "Supplier: ") + order.party_name, 12, "F2");
  row("Recorded by: " + order.created_by);
  rule(); headings();
  for (const item of items) {
    if (y < 90) { newPage(); headings(); }
    text(40, item.product_name); text(210, item.quantity); text(270, item.returned_quantity || 0);
    text(350, amount(item.unit_price), 9); text(455, amount(item.line_total), 9);
    y -= 19;
  }
  if (y < 260) newPage();
  rule();
  const credit = Number(order.returned_subtotal || 0) + Number(order.returned_tax || 0);
  const net = Number(order.order_total) - credit;
  const paid = Number(order.paid_amount) - Number(order.refunded_amount || 0);
  row("Original subtotal: " + amount(order.subtotal));
  row((order.tax_name || "Tax") + " (" + Number(order.tax_rate || 0).toFixed(2) + "%): " + amount(order.tax_amount));
  row("Original total: " + amount(order.order_total));
  row("Returns / cancellation credit: " + amount(credit));
  row("Net total: " + amount(net), 12, "F2");
  row("Payments: " + amount(order.paid_amount) + "  |  Refund: " + amount(order.refunded_amount));
  row("Net paid: " + amount(paid));
  row("Outstanding: " + amount(net - paid), 12, "F2");
  if (settings.invoice_footer) row(settings.invoice_footer);
  row("Internal inventory document; not a certified statutory tax invoice.");
  // PDF objects: catalog, page tree, standard fonts, then one page + stream per page.
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => (5 + i * 2) + " 0 R").join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"
  ];
  pages.forEach((page, i) => {
    page.push(`BT /F1 9 Tf 1 0 0 1 40 30 Tm (Page ${i + 1} of ${pages.length}) Tj ET`);
    const stream = page.join("\n");
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`);
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return { filename: reference + ".pdf", content: Buffer.from(pdf, "ascii") };
}

// Snapshot the order, items and settings in a single consistent transaction.
async function loadInvoice(id, conn = db) {
  const [rows] = await conn.execute(
    "SELECT o.*, p.email FROM inventory_orders o LEFT JOIN business_partners p ON p.id=o.partner_id WHERE o.id=?", [id]);
  if (!rows.length) return null;
  const [items] = await conn.execute("SELECT * FROM inventory_order_items WHERE order_id=? ORDER BY id", [id]);
  return { order: rows[0], items, settings: await getSettings(conn) };
}
module.exports = { createInvoicePDF, loadInvoice };
