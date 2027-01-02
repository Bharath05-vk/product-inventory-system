const express = require("express");
const { safe, problem, transaction, idValue } = require("./orders");
const { createInvoicePDF, loadInvoice } = require("./invoice-pdf");
const router = express.Router();

router.get("/orders/:id/pdf", safe(async (req, res) => {
  const snapshot = await transaction(conn => loadInvoice(idValue(req.params.id), conn));
  if (!snapshot) throw problem(404, "Order not found");
  const pdf = createInvoicePDF(snapshot.order, snapshot.items, snapshot.settings);
  res.type("application/pdf").attachment(pdf.filename).send(pdf.content);
}));
module.exports = router;
