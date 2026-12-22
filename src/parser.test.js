import test from "node:test";
import assert from "node:assert/strict";
import { extractInvoiceFields } from "./parser.js";

test("extracts vendor, date, total, and tax from a typical invoice", () => {
  const fields = extractInvoiceFields(`
    ACME Office Supply
    Invoice # 1042
    Invoice Date: 2025-03-08
    Subtotal $120.00
    Tax (8.25%) $9.90
    Grand Total $129.90
  `);
  assert.deepEqual(fields, {
    vendor: "ACME Office Supply",
    date: "2025-03-08",
    total: "129.90",
    tax: "9.90",
  });
});

test("normalizes written dates and leaves missing amounts blank", () => {
  const fields = extractInvoiceFields(`
    Little Corner Cafe
    Date: 8 March 2025
    Total due:
  `);
  assert.equal(fields.vendor, "Little Corner Cafe");
  assert.equal(fields.date, "2025-03-08");
  assert.equal(fields.total, "");
  assert.equal(fields.tax, "");
});

test("does not mistake subtotal or total tax for the invoice total", () => {
  const fields = extractInvoiceFields(`
    Bright Goods
    Subtotal $80.00
    Total tax $6.40
    Amount due $86.40
  `);
  assert.equal(fields.total, "86.40");
  assert.equal(fields.tax, "6.40");
});
