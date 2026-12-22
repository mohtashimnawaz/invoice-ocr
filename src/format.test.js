import test from "node:test";
import assert from "node:assert/strict";
import { formatMoney, normalizeCurrency, summarizeSpend } from "./format.js";

test("formats invoice amounts with their selected currency", () => {
  assert.match(formatMoney("12.5", "EUR"), /€\s?12\.50|12,50\s?€/);
  assert.equal(formatMoney("", "USD"), "—");
});

test("keeps totals grouped by currency instead of adding unlike amounts", () => {
  const totals = summarizeSpend([
    { total: "12.50", currency: "USD" },
    { total: "7.50", currency: "USD" },
    { total: "20", currency: "EUR" },
    { total: "", currency: "EUR" },
  ]);
  assert.equal(totals.length, 2);
  assert.match(totals.find((total) => total.includes("$")), /\$20\.00/);
  assert.match(totals.find((total) => total.includes("€")), /€20\.00|20,00\s?€/);
});

test("defaults unsupported stored currency codes to USD", () => {
  assert.equal(normalizeCurrency("XYZ"), "USD");
});
