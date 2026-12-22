const DATE_PATTERNS = [
  /\b(\d{4})[./-](\d{1,2})[./-](\d{1,2})\b/,
  /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/,
  /\b(\d{1,2})\s+([A-Za-z]{3,9})[,]?\s+(\d{2,4})\b/,
  /\b([A-Za-z]{3,9})\s+(\d{1,2})[,]?\s+(\d{2,4})\b/,
];

const MONTHS = new Map([
  ["jan", 1], ["january", 1], ["feb", 2], ["february", 2], ["mar", 3],
  ["march", 3], ["apr", 4], ["april", 4], ["may", 5], ["jun", 6],
  ["june", 6], ["jul", 7], ["july", 7], ["aug", 8], ["august", 8],
  ["sep", 9], ["sept", 9], ["september", 9], ["oct", 10], ["october", 10],
  ["nov", 11], ["november", 11], ["dec", 12], ["december", 12],
]);

function normalizeDate(line, fallbackYearFirst) {
  for (const [index, pattern] of DATE_PATTERNS.entries()) {
    const match = line.match(pattern);
    if (!match) continue;

    let year;
    let month;
    let day;

    if (index === 0) {
      [, year, month, day] = match;
    } else if (index === 1) {
      const first = Number(match[1]);
      const second = Number(match[2]);
      year = match[3];
      month = fallbackYearFirst ? second : first;
      day = fallbackYearFirst ? first : second;
      if (first > 12) {
        day = first;
        month = second;
      } else if (second > 12) {
        day = second;
        month = first;
      }
    } else if (index === 2) {
      [, day, month, year] = match;
      month = MONTHS.get(month.toLowerCase());
    } else {
      [, month, day, year] = match;
      month = MONTHS.get(month.toLowerCase());
    }

    year = Number(year);
    if (year < 100) year += year < 50 ? 2000 : 1900;
    month = Number(month);
    day = Number(day);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      continue;
    }
    return date.toISOString().slice(0, 10);
  }
  return "";
}

function parseAmount(line) {
  const matches = [...line.matchAll(/(?:[$€£₹]\s*)?(-?\d[\d,]*(?:\.\d{1,2})?)/g)];
  if (!matches.length) return "";
  const amount = matches[matches.length - 1][1].replaceAll(",", "");
  return Number.isFinite(Number(amount)) ? Number(amount).toFixed(2) : "";
}

function getVendor(lines) {
  const skip = /\b(invoice|receipt|bill to|ship to|date|tel|phone|www\.|https?:|tax id|vat|gst|email|address|no\.|#)\b/i;
  return lines.find((line) => {
    const letters = line.replace(/[^A-Za-z]/g, "");
    return letters.length >= 3 && !skip.test(line) && !/\d{2,}/.test(line);
  }) ?? "";
}

export function extractInvoiceFields(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const normalized = lines.map((line) => line.toLowerCase());
  const dateIndex = normalized.findIndex((line) => /\b(date|issued|invoice date)\b/.test(line));
  const dateLine = dateIndex >= 0 ? lines[dateIndex] : lines.find((line) => DATE_PATTERNS.some((pattern) => pattern.test(line))) ?? "";
  const totalIndex = normalized.findIndex((line) => /\b(grand total|amount due|balance due|total due|total)\b/.test(line) && !/\b(subtotal|tax total|total tax)\b/.test(line));
  const taxIndex = normalized.findIndex((line) => /\b(tax|vat|gst)\b/.test(line));

  return {
    vendor: getVendor(lines),
    date: dateLine ? normalizeDate(dateLine, /\b(yyyy|year-month-day)\b/i.test(dateLine)) : "",
    total: totalIndex >= 0 ? parseAmount(lines[totalIndex]) : "",
    tax: taxIndex >= 0 ? parseAmount(lines[taxIndex]) : "",
  };
}
