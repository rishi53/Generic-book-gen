(function (global) {
  "use strict";

  const $ = (id) => document.getElementById(id);

  function buildBookInnerHtml(state, cfg) {
    const esc = global.BookApp.escapeHtml;
    const fmt = global.BookApp.formatAiContent;
    let html = "";

    // Page 1: Title, Subtitle, Author
    html += `<section class="bk-cover-page">
      <h1 class="bk-title">${esc(state.title || "Untitled Book")}</h1>
      ${state.subtitle ? `<h2 class="bk-subtitle">${esc(state.subtitle)}</h2>` : ""}
      ${state.author ? `<p class="bk-author">${esc(state.author)}</p>` : ""}
    </section>`;

    if (!state.toc || !state.toc.length) return html;

    // Page 2: Table of Content (Dark Bluish-Purple Clickable Links + End Line)
    html += `<div class="bk-page-break"></div>`;
    html += `<section id="toc-section">
      <h2 class="bk-toc-heading">Table of Content</h2>
      <div class="bk-toc-list">`;

    state.toc.forEach((entry, idx) => {
      if (entry.type === "part") {
        const pLabel = `${entry.partNo || entry.raw}${entry.partName ? ": " + entry.partName : ""}`;
        html += `<p class="bk-toc-part"><a class="bk-toc-link" href="#sec-${idx}">${esc(pLabel)}</a></p>`;
      } else {
        const cTitle = entry.chapterTitle || entry.raw;
        html += `<p class="bk-toc-normal"><a class="bk-toc-link" href="#sec-${idx}">${esc(cTitle)}</a></p>`;
      }
    });

    html += `</div><hr class="bk-end-line" /></section>`;

    // Sequential Parts & Chapters (No Empty Blank Pages)
    state.toc.forEach((entry, idx) => {
      html += `<div class="bk-page-break"></div>`;

      if (entry.type === "part") {
        html += `<section id="sec-${idx}" class="bk-part-page">
          <p class="bk-part-no">${esc((entry.partNo || entry.raw).toUpperCase())}</p>
          ${entry.partName ? `<p class="bk-part-name">${esc(entry.partName)}</p>` : ""}
        </section>`;
      } else {
        const cTitle = entry.chapterTitle || entry.raw;
        html += `<section id="sec-${idx}">
          <h2 class="bk-chapter-title">${esc(cTitle)}</h2>
          <div class="bk-body">${fmt(entry.body || "", true)}</div>`;

        if (Array.isArray(entry.subtitles) && entry.subtitles.length > 0) {
          entry.subtitles.forEach((sub) => {
            html += `<div class="bk-page-break"></div>
              <h3 class="bk-subtitle-heading">${esc(sub.title || "")}</h3>
              <div class="bk-body">${fmt(sub.body || "", false)}</div>`;
          });
        }

        html += `<hr class="bk-end-line" /></section>`;
      }
    });

    return html;
  }

  function buildPrintablePdfHtml(innerHtml, bookTitle, cfg) {
    const esc = global.BookApp.escapeHtml;
    const margin = parseInt(cfg.pageMargin, 10) || 20;
    const coverMinH = Math.max(180, 297 - margin * 2 - 14);

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${esc(bookTitle || "My Book")}</title>
<style>
  @page {
    size: A4 portrait;
    margin: ${margin}mm 18mm;
    @top-right {
      content: counter(page);
      font-family: Arial, sans-serif;
      font-size: 10pt;
      color: #334155;
    }
  }
  @page :first {
    @top-right { content: none; }
  }
  body {
    margin: 0;
    padding: 0;
    color: #0f172a;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .bk-cover-page {
    min-height: ${coverMinH}mm;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
  }
  .bk-title {
    font-family: ${cfg.titleFont};
    font-size: ${cfg.titleSize}pt;
    margin: 0 0 10pt 0;
    line-height: 1.25;
  }
  .bk-subtitle {
    font-family: ${cfg.subFont};
    font-size: ${cfg.subSize}pt;
    font-weight: bold;
    margin: 0 0 14pt 0;
    line-height: 1.3;
  }
  .bk-author {
    font-family: Arial, sans-serif;
    font-size: ${cfg.authorSize}pt;
    font-style: italic;
    margin: 0;
    color: #334155;
  }
  .bk-page-break {
    page-break-before: always;
    break-before: page;
    height: 0;
    margin: 0;
    border: none;
  }
  .bk-toc-heading {
    font-family: Arial, sans-serif;
    font-size: ${cfg.tocHeadSize}pt;
    font-weight: bold;
    text-align: center;
    margin: 0 0 16pt 0;
  }
  .bk-toc-normal {
    font-family: Arial, sans-serif;
    font-size: ${cfg.tocNormalSize}pt;
    margin: 0;
    padding: 1.5pt 0;
    line-height: 1.4;
  }
  .bk-toc-part {
    font-family: Arial, sans-serif;
    font-size: ${cfg.tocPartSize}pt;
    font-weight: bold;
    margin: 14pt 0;
    line-height: 1.4;
  }
  .bk-toc-link {
    color: ${cfg.tocLinkColor};
    text-decoration: none;
  }
  .bk-part-page {
    min-height: ${coverMinH}mm;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
  }
  .bk-part-no {
    font-family: Merriweather, "Noto Serif", Georgia, serif;
    font-size: ${cfg.partNoSize}pt;
    font-weight: bold;
    text-transform: uppercase;
    margin: 0 0 12pt 0;
  }
  .bk-part-name {
    font-family: Arial, sans-serif;
    font-size: ${cfg.partNameSize}pt;
    font-weight: bold;
    text-decoration: underline;
    margin: 0;
  }
  .bk-chapter-title {
    font-family: Arial, sans-serif;
    font-size: ${cfg.chapTitleSize}pt;
    font-weight: bold;
    text-align: center;
    margin: 0 0 16pt 0;
    break-after: avoid;
  }
  .bk-subtitle-heading {
    font-family: Arial, sans-serif;
    font-size: ${cfg.subChapSize}pt;
    font-weight: bold;
    text-align: left;
    margin: 0 0 12pt 0;
    break-after: avoid;
  }
  .bk-body {
    font-family: ${cfg.bodyFont};
    font-size: ${cfg.bodySize}pt;
    line-height: 1.6;
    color: #1e293b;
  }
  .bk-body p { margin: 0 0 10pt 0; }
  .bk-body h2, .bk-body h3, .bk-body h4 {
    font-family: ${cfg.bodyFont};
    font-weight: bold;
    margin: 12pt 0 6pt 0;
  }
  .bk-first-cap {
    font-size: ${cfg.firstLetterSize}pt;
    font-weight: bold;
  }
  .bk-end-line {
    border: none;
    border-top: 1.5px solid #334155;
    margin: 18pt 0 0 0;
  }
</style>
</head>
<body>
${innerHtml}
</body>
</html>`;
  }

  function renderBookPreview() {
    const state = global.BookApp.getState();
    const cfg = global.BookApp.getConfig();
    global.BookApp.applyCustomCssVars();

    const sheet = $("bookPreviewSheet");
    if (state.exportSource === "editor") {
      sheet.innerHTML = $("wordEditor").innerHTML;
    } else {
      if (!state.title && (!state.toc || !state.toc.length)) {
        sheet.innerHTML = `<p style="color:#64748b; text-align:center; padding:40px 10px;">Your book preview will appear here once you add a Title and Table of Content.</p>`;
        return;
      }
      sheet.innerHTML = buildBookInnerHtml(state, cfg);
    }

    // Make clickable TOC links jump smoothly inside preview
    sheet.querySelectorAll("a.bk-toc-link").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const targetId = link.getAttribute("href").replace("#", "");
        const targetEl = sheet.querySelector("#" + targetId);
        if (targetEl) targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  function exportFinalPdf() {
    const state = global.BookApp.getState();
    const cfg = global.BookApp.getConfig();
    const inner = state.exportSource === "editor"
      ? $("wordEditor").innerHTML
      : buildBookInnerHtml(state, cfg);

    if (!state.title && state.exportSource === "auto") {
      global.BookApp.notify("Please create or load a book first.");
      return;
    }

    const pdfHtml = buildPrintablePdfHtml(inner, state.title || "My-Book", cfg);
    if (global.AndroidBridge && global.AndroidBridge.exportPdf) {
      global.AndroidBridge.exportPdf(pdfHtml, state.title || "My-Book", "A4");
    } else {
      const w = window.open("", "_blank");
      w.document.write(pdfHtml);
      w.document.close();
      w.print();
    }
  }

  function exportFinalEpub() {
    const state = global.BookApp.getState();
    const cfg = global.BookApp.getConfig();
    if (!state.title || !state.toc || !state.toc.length) {
      global.BookApp.notify("Please add Title and Chapters before exporting EPUB.");
      return;
    }

    const b64 = global.BookEpubBuilder.buildEpubBase64(state, cfg, global.BookApp.formatAiContent);
    if (global.AndroidBridge && global.AndroidBridge.exportEpubBase64) {
      global.AndroidBridge.exportEpubBase64(b64, state.title || "My-Book");
    } else if (global.AndroidBridge && global.AndroidBridge.exportDocxBase64) {
      global.AndroidBridge.exportDocxBase64(b64, state.title || "My-Book");
    } else {
      global.BookApp.notify("EPUB export works inside the Android app.");
    }
  }

  // Word Editor Helpers
  function loadFormattedBookIntoEditor() {
    const state = global.BookApp.getState();
    const cfg = global.BookApp.getConfig();
    if (!state.title && !state.toc.length) {
      global.BookApp.notify("Create a book first in the Create tab.");
      return;
    }
    $("wordEditor").innerHTML = buildBookInnerHtml(state, cfg);
    state.editorHtml = $("wordEditor").innerHTML;
    setExportSource("editor");
    global.BookApp.saveDraft();
    global.BookApp.notify("Book loaded into Word Editor!");
  }

  function openBookInWordEditor() {
    loadFormattedBookIntoEditor();
    switchNav("view-editor");
  }

  function exportFromEditor(type) {
    setExportSource("editor");
    if (type === "pdf") exportFinalPdf();
    else exportFinalEpub();
  }

  function edCmd(cmd, val = null) {
    document.execCommand(cmd, false, val);
    $("wordEditor").focus();
    global.BookApp.getState().editorHtml = $("wordEditor").innerHTML;
    global.BookApp.saveDraft();
  }

  function edFont(f) { if (f) edCmd("fontName", f); }
  function edSize(sz) { if (sz) edCmd("fontSize", sz); }
  function edInsertHR() { edCmd("insertHTML", `<hr class="bk-end-line" /><p></p>`); }
  function edInsertPageBreak() { edCmd("insertHTML", `<div class="bk-page-break"></div><p></p>`); }

  function setExportSource(src) {
    const state = global.BookApp.getState();
    state.exportSource = src;
    $("srcAutoBtn").textContent = src === "auto" ? "Using: Auto Book ✓" : "Use Auto Book";
    $("srcEditorBtn").textContent = src === "editor" ? "Using: Word Editor ✓" : "Use Word Editor";
    global.BookApp.saveDraft();
    renderBookPreview();
  }

  function switchNav(tabId) {
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    $(tabId).classList.add("active");
    if (tabId === "view-preview") renderBookPreview();
  }

  global.handleAndroidBack = function () {
    const active = document.querySelector(".view.active");
    if (active && active.id !== "view-wizard") {
      switchNav("view-wizard");
      return "handled";
    }
    return "exit";
  };

  // Restore saved editor html if present
  const initState = global.BookApp.getState();
  if (initState.editorHtml) {
    $("wordEditor").innerHTML = initState.editorHtml;
  }
  $("wordEditor").addEventListener("input", () => {
    global.BookApp.getState().editorHtml = $("wordEditor").innerHTML;
    global.BookApp.saveDraft();
  });

  Object.assign(global, {
    switchNav,
    renderBookPreview,
    exportFinalPdf,
    exportFinalDocx: exportFinalEpub,
    exportFinalEpub,
    loadFormattedBookIntoEditor,
    openBookInWordEditor,
    exportFromEditor,
    edCmd,
    edFont,
    edSize,
    edInsertHR,
    edInsertPageBreak,
    setExportSource
  });
})(window);
