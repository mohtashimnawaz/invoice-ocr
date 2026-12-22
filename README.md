# Ledgerly — Invoice OCR & Expense Extractor

A browser-based invoice workspace that reads image and PDF invoices, extracts common expense fields, lets you review and edit them, and exports saved records as a spreadsheet-friendly CSV.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. OCR is performed in your browser; uploaded files are not sent to an application server. Saved invoice fields are kept in this browser's local storage.

## Use

Upload or drop a JPG, PNG, WEBP, or PDF up to 15 MB. Check and correct the vendor, date, total, tax, and currency fields, then save the invoice. Spend totals stay grouped by currency rather than adding unlike amounts. OCR confidence is shown only for scanned records; manual entries are labeled separately. The confidence score is an OCR-wide estimate, not a guarantee that every extracted field is correct. Export the saved records, including currency, using **Export CSV**.

## Checks

```sh
npm test
npm run build
```
