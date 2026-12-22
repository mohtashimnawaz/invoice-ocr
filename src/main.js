import { extractInvoiceFields } from "./parser.js";
import { CURRENCIES, formatMoney, normalizeCurrency, summarizeSpend } from "./format.js";
import "./style.css";

const STORAGE_KEY = "ledgerly-invoices";
const app = document.querySelector("#app");
let invoices = loadInvoices();
let activeFileName = "";
let rawText = "";
let ocrConfidence = 0;
let editingId = null;
let invoiceQuery = "";
let busy = false;

function loadInvoices() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.error("Could not load saved invoices:", error);
    return [];
  }
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function render() {
  const totalSpend = summarizeSpend(invoices);
  const ocrInvoices = invoices.filter((invoice) =>
    typeof invoice.confidence === "number" && Number.isFinite(invoice.confidence),
  );
  const avgConfidence = ocrInvoices.length
    ? Math.round(ocrInvoices.reduce((sum, invoice) => sum + invoice.confidence, 0) / ocrInvoices.length)
    : 0;

  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <a class="brand" href="#" aria-label="Ledgerly home">
          <span class="brand-mark">L</span>
          <span>ledgerly<span class="brand-dot">.</span></span>
        </a>
        <div class="workspace-label">WORKSPACE</div>
        <button class="nav-item active" type="button" aria-label="Invoices"><span class="nav-icon">▦</span> Invoices <span class="nav-count">${invoices.length}</span></button>
        <div class="sidebar-bottom">
          <div class="privacy-card"><span class="privacy-icon">◈</span><div><strong>Private by design</strong><p>OCR runs right here in your browser. Your files stay yours.</p></div></div>
          <div class="profile"><span class="avatar">Y</span><div><strong>Your workspace</strong><small>Personal account</small></div><span class="profile-more">···</span></div>
        </div>
      </aside>

      <main class="main">
        <header class="topbar"><div class="breadcrumb">Workspace <span>/</span> <strong>Invoices</strong></div><div class="topbar-note"><span class="online-dot"></span> All changes saved locally</div></header>
        <div class="content">
          <section class="page-heading">
            <div><div class="eyebrow">YOUR EXPENSES, ORGANIZED</div><h1>Invoice workspace</h1><p>Turn paper trails into a clear picture of your spending.</p></div>
            <button class="button button-dark" id="upload-top" type="button"><span>＋</span> Add invoice</button>
          </section>

          <section class="stats" aria-label="Invoice overview">
            <article class="stat-card"><div class="stat-label">TOTAL SPEND <span class="stat-icon mint">↗</span></div><div class="stat-value spend-value">${totalSpend.length ? totalSpend.map(escapeHtml).join("<span class=\"spend-separator\"> · </span>") : formatMoney(0)}</div><div class="stat-caption">Across ${invoices.length} saved ${invoices.length === 1 ? "invoice" : "invoices"}${totalSpend.length > 1 ? " · grouped by currency" : ""}</div></article>
            <article class="stat-card"><div class="stat-label">INVOICES PROCESSED <span class="stat-icon lilac">▤</span></div><div class="stat-value">${invoices.length}</div><div class="stat-caption">Your expense records</div></article>
            <article class="stat-card"><div class="stat-label">AVG. OCR CONFIDENCE <span class="stat-icon peach">✳</span></div><div class="stat-value">${ocrInvoices.length ? `${avgConfidence}%` : "—"}</div><div class="stat-caption">${ocrInvoices.length ? `Across ${ocrInvoices.length} OCR ${ocrInvoices.length === 1 ? "invoice" : "invoices"}` : "No OCR results to average yet"}</div></article>
          </section>

          <section class="upload-panel">
            <div class="upload-copy"><div class="upload-symbol">✳</div><div><h2>Start with a receipt or invoice</h2><p>Drop in a file and we’ll find the details for you.</p><div class="file-hint"><span>↳</span> JPG, PNG, WEBP or PDF <i>·</i> Max 15 MB</div></div></div>
            <div class="upload-actions"><button class="button button-quiet" id="manual-add" type="button">Enter manually</button><button class="button button-outline" id="upload-main" type="button"><span>↑</span> Upload a file</button></div>
            <input id="file-input" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" hidden />
            <div class="drop-overlay" aria-hidden="true">Drop your invoice to get started</div>
          </section>

          <div id="status" class="status" role="status" aria-live="polite"></div>
          <section id="editor" class="editor-card" hidden></section>

          <section class="records-section">
            <div class="section-heading"><div><h2>Recent invoices</h2><p>Your extracted and reviewed expenses.</p></div><div class="table-tools"><label class="search-box"><span aria-hidden="true">⌕</span><input id="invoice-search" type="search" value="${escapeHtml(invoiceQuery)}" placeholder="Search invoices" aria-label="Search invoices" /></label><button id="export" class="button button-export" type="button" ${invoices.length ? "" : "disabled"}>↓ <span>Export CSV</span></button></div></div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>VENDOR</th><th>INVOICE DATE</th><th>TOTAL</th><th>TAX</th><th>CONFIDENCE</th><th></th></tr></thead>
                <tbody id="invoice-rows">${renderInvoiceRows()}</tbody>
              </table>
            </div>
          </section>
          <footer class="footer-note"><span>✳</span> A little less paperwork, a lot more clarity.</footer>
        </div>
      </main>
    </div>`;

  bindEvents();
  if (editingId || rawText) renderEditor();
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function renderInvoiceRows() {
  const query = invoiceQuery.trim().toLowerCase();
  const matchingInvoices = invoices.filter((invoice) =>
    [invoice.vendor, invoice.fileName, invoice.date, invoice.total, invoice.tax, invoice.currency]
      .some((value) => String(value ?? "").toLowerCase().includes(query)),
  );
  if (matchingInvoices.length) {
    return matchingInvoices.map((invoice) => `
      <tr>
        <td><div class="vendor-cell"><span class="vendor-avatar">${escapeHtml((invoice.vendor || "?").trim().charAt(0).toUpperCase())}</span><div><strong>${escapeHtml(invoice.vendor || "Untitled vendor")}</strong><small>${escapeHtml(invoice.fileName || "Manually added")}</small></div></div></td>
        <td>${escapeHtml(formatDate(invoice.date))}</td><td class="amount">${formatMoney(invoice.total, invoice.currency)}</td><td>${formatMoney(invoice.tax, invoice.currency)}</td>
        <td>${typeof invoice.confidence === "number" && Number.isFinite(invoice.confidence)
          ? `<span class="confidence ${invoice.confidence < 70 ? "low" : ""}"><span></span>${invoice.confidence}%</span>`
          : `<span class="confidence manual-confidence">Manual</span>`}</td>
        <td><div class="row-actions"><button class="icon-button edit-record" data-id="${escapeHtml(invoice.id)}" aria-label="Edit ${escapeHtml(invoice.vendor)}">✎</button><button class="icon-button delete-record" data-id="${escapeHtml(invoice.id)}" aria-label="Delete ${escapeHtml(invoice.vendor)}">×</button></div></td>
      </tr>`).join("");
  }
  if (invoices.length) {
    return `<tr><td class="empty-cell" colspan="6"><strong>No matching invoices</strong><p>Try a different search or clear the filter.</p><button class="text-button clear-search" type="button">Clear search <span>×</span></button></td></tr>`;
  }
  return `<tr><td class="empty-cell" colspan="6"><div class="empty-icon">▤</div><strong>No invoices just yet</strong><p>Upload an invoice and your extracted expenses will show up here.</p><button class="text-button" id="empty-upload" type="button">Upload your first invoice <span>→</span></button></td></tr>`;
}

function bindEvents() {
  const input = document.querySelector("#file-input");
  const upload = () => input.click();
  document.querySelector("#upload-top").addEventListener("click", upload);
  document.querySelector("#upload-main").addEventListener("click", upload);
  document.querySelector("#manual-add").addEventListener("click", () => {
    editingId = null;
    rawText = "";
    activeFileName = "";
    ocrConfidence = 0;
    render();
    renderEditor({ vendor: "", date: "", total: "", tax: "" });
    document.querySelector("#editor").scrollIntoView({ behavior: "smooth", block: "center" });
  });
  document.querySelector("#empty-upload")?.addEventListener("click", upload);
  input.addEventListener("change", () => {
    const [file] = input.files ?? [];
    if (file) processFile(file);
    input.value = "";
  });

  const panel = document.querySelector(".upload-panel");
  panel.addEventListener("dragover", (event) => {
    event.preventDefault();
    panel.classList.add("dragging");
  });
  panel.addEventListener("dragleave", (event) => {
    if (!panel.contains(event.relatedTarget)) panel.classList.remove("dragging");
  });
  panel.addEventListener("drop", (event) => {
    event.preventDefault();
    panel.classList.remove("dragging");
    const [file] = event.dataTransfer.files;
    if (file) processFile(file);
  });
  document.querySelector("#export").addEventListener("click", exportCsv);
  document.querySelector("#invoice-search").addEventListener("input", (event) => {
    invoiceQuery = event.currentTarget.value;
    document.querySelector("#invoice-rows").innerHTML = renderInvoiceRows();
  });
  document.querySelector("#invoice-rows").addEventListener("click", (event) => {
    if (event.target.closest(".clear-search")) {
      invoiceQuery = "";
      render();
      return;
    }
    const editButton = event.target.closest(".edit-record");
    if (editButton) {
      editingId = editButton.dataset.id;
      rawText = "";
      activeFileName = "";
      render();
      document.querySelector("#editor").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const deleteButton = event.target.closest(".delete-record");
    if (deleteButton) {
      const updatedInvoices = invoices.filter((invoice) => invoice.id !== deleteButton.dataset.id);
      if (persistInvoices(updatedInvoices)) render();
    }
  });
}

function setStatus(message = "", type = "info") {
  const status = document.querySelector("#status");
  status.className = `status ${type}`;
  status.innerHTML = message ? `<span class="status-dot"></span>${escapeHtml(message)}` : "";
}

async function processFile(file) {
  if (busy) return;
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const supported = isPdf || ["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!supported) {
    setStatus("Choose a JPG, PNG, WEBP, or PDF file.", "error");
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    setStatus("That file is over 15 MB. Choose a smaller file to continue.", "error");
    return;
  }

  busy = true;
  editingId = null;
  rawText = "";
  activeFileName = file.name;
  render();
  const panel = document.querySelector(".upload-panel");
  panel.classList.add("processing");
  setStatus(`Preparing ${file.name}…`, "info");

  let worker;
  try {
    const { createWorker } = await import("tesseract.js");
    worker = await createWorker("eng", 1, {
      logger: (event) => {
        if (event.status === "recognizing text") {
          setStatus(`Reading invoice… ${Math.round(event.progress * 100)}%`, "info");
        }
      },
    });
    let resultText = "";
    let confidenceTotal = 0;
    let pageCount = 0;

    if (isPdf) {
      const [pdfjsLib, pdfWorker] = await Promise.all([
        import("pdfjs-dist"),
        import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker.default;
      const data = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data }).promise;
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        setStatus(`Reading page ${pageNumber} of ${pdf.numPages}…`, "info");
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport }).promise;
        const result = await worker.recognize(canvas);
        resultText += `${result.data.text}\n`;
        confidenceTotal += result.data.confidence || 0;
        pageCount += 1;
        canvas.width = 0;
        canvas.height = 0;
      }
    } else {
      setStatus("Reading invoice…", "info");
      const result = await worker.recognize(file);
      resultText = result.data.text;
      confidenceTotal = result.data.confidence || 0;
      pageCount = 1;
    }

    rawText = resultText.trim();
    ocrConfidence = pageCount ? Math.round(confidenceTotal / pageCount) : 0;
    const fields = extractInvoiceFields(rawText);
    render();
    renderEditor(fields);
    setStatus(rawText ? "Text extracted. Check the fields before saving." : "No text was detected. You can enter the invoice details manually.", rawText ? "success" : "warning");
    document.querySelector("#editor").scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (error) {
    console.error("Invoice OCR failed:", error);
    rawText = "";
    ocrConfidence = 0;
    render();
    renderEditor({ vendor: "", date: "", total: "", tax: "" });
    setStatus(`Could not read this file: ${error.message || "OCR failed"}. Try another file or enter the details manually.`, "error");
  } finally {
    if (worker) await worker.terminate();
    busy = false;
    document.querySelector(".upload-panel")?.classList.remove("processing");
  }
}

function renderEditor(fields = null) {
  const editor = document.querySelector("#editor");
  if (!editor) return;
  const invoice = editingId ? invoices.find((item) => item.id === editingId) : null;
  if (!invoice && !rawText && !fields) {
    editor.hidden = true;
    return;
  }
  const values = fields ?? invoice ?? { vendor: "", date: "", total: "", tax: "" };
  const confidence = invoice?.confidence ?? (rawText ? ocrConfidence : null);
  editor.hidden = false;
  editor.innerHTML = `
    <div class="editor-heading"><div><div class="eyebrow">${editingId ? "REVIEW RECORD" : rawText ? "EXTRACTION PREVIEW" : "MANUAL ENTRY"}</div><h2>${editingId ? "Edit invoice details" : rawText ? "Review your invoice" : "Add invoice details"}</h2><p>${editingId ? "Make any corrections and save your changes." : rawText ? `Extracted from <strong>${escapeHtml(activeFileName)}</strong>. Check everything looks right.` : "Enter the details below, then save them to your expense list."}</p></div><button type="button" class="icon-button close-editor" aria-label="Close editor">×</button></div>
    ${confidence === null
      ? `<div class="confidence-banner manual-banner"><span class="confidence-spark">✎</span><span><strong>Manual entry</strong><small>No OCR score — these details are being entered by hand.</small></span></div>`
      : `<div class="confidence-banner"><span class="confidence-spark">✳</span><span><strong>${confidence}% OCR confidence</strong><small>${confidence < 70 ? "Worth a closer look — OCR can stumble on handwriting or tilted pages." : "OCR did its best. A quick check is always a good idea."}</small></span><span class="confidence-track"><i style="width:${Math.max(0, Math.min(100, confidence))}%"></i></span></div>`}
    <form id="invoice-form">
      <div class="form-grid">
        <label>Vendor name<input name="vendor" value="${escapeHtml(values.vendor)}" placeholder="e.g. Northstar Supplies" autocomplete="organization" /></label>
        <label>Invoice date<input name="date" type="date" value="${escapeHtml(values.date)}" /></label>
        <label>Total amount<input name="total" type="number" min="0" step="0.01" value="${escapeHtml(values.total)}" placeholder="0.00" /></label>
        <label>Tax amount<input name="tax" type="number" min="0" step="0.01" value="${escapeHtml(values.tax)}" placeholder="0.00" /></label>
        <label>Currency<select name="currency">${Object.entries(CURRENCIES).map(([code, name]) =>
          `<option value="${code}" ${normalizeCurrency(values.currency) === code ? "selected" : ""}>${code} — ${name}</option>`,
        ).join("")}</select></label>
      </div>
      <div class="editor-footer"><div class="raw-preview">${rawText ? `<details><summary>View extracted text</summary><pre>${escapeHtml(rawText)}</pre></details>` : editingId ? `<span class="manual-note">Fields are editable — update any detail.</span>` : `<span class="manual-note">Add at least one detail to save this invoice.</span>`}</div><div class="form-actions"><button type="button" class="button button-quiet cancel-edit">Cancel</button><button type="submit" class="button button-dark">${editingId ? "Save changes" : "Save invoice"} <span>→</span></button></div></div>
    </form>`;

  editor.querySelector(".close-editor").addEventListener("click", closeEditor);
  editor.querySelector(".cancel-edit").addEventListener("click", closeEditor);
  editor.querySelector("#invoice-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const record = {
      id: editingId ?? crypto.randomUUID(),
      vendor: String(formData.get("vendor")).trim(),
      date: String(formData.get("date")),
      total: String(formData.get("total")),
      tax: String(formData.get("tax")),
      currency: normalizeCurrency(String(formData.get("currency"))),
      confidence: editingId ? invoice.confidence : rawText ? ocrConfidence : null,
      fileName: editingId ? invoice.fileName : activeFileName,
    };
    if (!record.vendor && !record.date && !record.total && !record.tax) {
      setStatus("Add at least one invoice detail before saving.", "error");
      return;
    }
    const updatedInvoices = editingId
      ? invoices.map((item) => item.id === editingId ? record : item)
      : [record, ...invoices];
    if (!persistInvoices(updatedInvoices)) return;
    editingId = null;
    rawText = "";
    activeFileName = "";
    invoiceQuery = "";
    render();
    setStatus("Invoice saved to this browser.", "success");
  });
}

function closeEditor() {
  editingId = null;
  rawText = "";
  activeFileName = "";
  document.querySelector("#editor").hidden = true;
  setStatus();
}

function persistInvoices(updatedInvoices = invoices) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedInvoices));
    invoices = updatedInvoices;
    return true;
  } catch (error) {
    console.error("Could not save invoices:", error);
    setStatus("Could not save to this browser. Check available storage and try again.", "error");
    return false;
  }
}

function exportCsv() {
  if (!invoices.length) return;
  const columns = ["Vendor", "Invoice date", "Total amount", "Tax amount", "Currency", "OCR confidence", "Source file"];
  const rows = invoices.map((invoice) => [
    invoice.vendor, invoice.date, invoice.total, invoice.tax, normalizeCurrency(invoice.currency),
    typeof invoice.confidence === "number" && Number.isFinite(invoice.confidence) ? `${invoice.confidence}%` : "Manual",
    invoice.fileName,
  ]);
  const csv = [columns, ...rows]
    .map((row) => row.map((value) => {
      const text = String(value ?? "");
      const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safeText.replaceAll('"', '""')}"`;
    }).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `invoice-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

render();
