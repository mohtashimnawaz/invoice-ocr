export const CURRENCIES = {
  USD: "US Dollar",
  EUR: "Euro",
  GBP: "British Pound",
  INR: "Indian Rupee",
  CAD: "Canadian Dollar",
  AUD: "Australian Dollar",
  JPY: "Japanese Yen",
};

export function normalizeCurrency(value) {
  return Object.hasOwn(CURRENCIES, value) ? value : "USD";
}

export function formatMoney(value, currency = "USD") {
  if (value === "" || value === null || value === undefined) return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: normalizeCurrency(currency),
  }).format(amount);
}

export function summarizeSpend(invoices) {
  const totals = new Map();
  for (const invoice of invoices) {
    if (invoice.total === "" || invoice.total === null || invoice.total === undefined) continue;
    const amount = Number(invoice.total);
    if (!Number.isFinite(amount)) continue;
    const currency = normalizeCurrency(invoice.currency);
    totals.set(currency, (totals.get(currency) ?? 0) + amount);
  }
  return [...totals.entries()]
    .sort(([currencyA], [currencyB]) => currencyA.localeCompare(currencyB))
    .map(([currency, amount]) => formatMoney(amount, currency));
}
