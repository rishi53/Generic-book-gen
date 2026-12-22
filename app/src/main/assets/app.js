(function (global) {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const DEFAULT_CUSTOM_SETTINGS = {
    custTitleFont: 'Impact, "Arial Black", sans-serif-condensed, sans-serif',
    custTitleSize: "24",
    custSubFont: 'Oswald, "Roboto Condensed", "Arial Narrow", sans-serif-condensed, sans-serif',
    custSubSize: "18",
    custAuthorSize: "11",
    custTocLinkColor: "#2b1b7f",
    custTocHeadSize: "20",
    custTocNormalSize: "11",
    custTocPartSize: "12",
    custPartNoSize: "26",
    custPartNameSize: "24",
    custChapTitleSize: "20",
    custBodySize: "11",
    custFirstLetterSize: "18",
    custSubChapSize: "14",
    custBodyFont: "Arial, sans-serif",
    custPageMargin: "20"
  };

  let bookState = {
    title: "",
    subtitle: "",
    author: "",
    toc: [], // { type: 'normal'|'part', raw, chapterTitle, body, subtitles:[{title, body}], partNo, partName }
    currentIndex: 0,
    editorHtml: "",
    exportSource: "auto"
  };

  function notify(msg) {
    if (global.AndroidBridge && global.AndroidBridge.showToast) {
      global.AndroidBridge.showToast(msg);
    } else {
      alert(msg);
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Clean AI Markdown (# headings, **bold**, *italic*, * bullets) & strip stray # / *
  function formatInlineMd(raw) {
    let txt = escapeHtml(raw);
    txt = txt.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
    txt = txt.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    txt = txt.replace(/\*([^*\n]+?)\*/g, "<em>$1</em>");
    // Remove any leftover stray * or # characters
    txt = txt.replace(/[*#]/g, "");
    return txt;
  }

  function wrapFirstLetterDropCap(htmlStr) {
    // Wrap first visible character inside the first <p> (or first text node) in 18pt bold span
    const pMatch = htmlStr.match(/<p(\b[^>]*)>/i);
    const startSearchFrom = pMatch ? htmlStr.indexOf(pMatch[0]) + pMatch[0].length : 0;

    let inTag = false;
    for (let i = startSearchFrom; i < htmlStr.length; i++) {
      const ch = htmlStr[i];
      if (ch === "<") { inTag = true; continue; }
      if (ch === ">") { inTag = false; continue; }
      if (inTag) continue;
      if (/\s/.test(ch)) continue;
      // Handle HTML entities like &amp;
      if (ch === "&") {
        const semi = htmlStr.indexOf(";", i);
        if (semi !== -1 && semi - i < 8) {
          const ent = htmlStr.slice(i, semi + 1);
          return htmlStr.slice(0, i) + `<span class="bk-first-cap first-cap">${ent}</span>` + htmlStr.slice(semi + 1);
        }
      }
      return htmlStr.slice(0, i) + `<span class="bk-first-cap first-cap">${ch}</span>` + htmlStr.slice(i + 1);
    }
    return htmlStr;
  }

  function formatAiContent(rawText, useDropCap) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let inList = false;

    const closeList = () => {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
    };

    for (let rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        closeList();
        continue;
      }

      // Markdown # Headings
      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        closeList();
        const level = Math.min(4, hMatch[1].length + 1); // h2..h4
        out.push(`<h${level}>${formatInlineMd(hMatch[2])}</h${level}>`);
        continue;
      }

      // Markdown bullet lists (* item or - item)
      const listMatch = trimmed.match(/^(?:[*+-])\s+(.+)$/);
      if (listMatch) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li>${formatInlineMd(listMatch[1])}</li>`);
        continue;
      }

      closeList();
      out.push(`<p>${formatInlineMd(trimmed)}</p>`);
    }

    closeList();
    let finalHtml = out.join("\n");
    if (useDropCap && finalHtml) {
      finalHtml = wrapFirstLetterDropCap(finalHtml);
    }
    return finalHtml;
  }

  function getBookConfig() {
    return {
      titleFont: $("custTitleFont").value,
      titleSize: $("custTitleSize").value || "24",
      subFont: $("custSubFont").value,
      subSize: $("custSubSize").value || "18",
      authorSize: $("custAuthorSize").value || "11",
      tocLinkColor: $("custTocLinkColor").value || "#2b1b7f",
      tocHeadSize: $("custTocHeadSize").value || "20",
      tocNormalSize: $("custTocNormalSize").value || "11",
      tocPartSize: $("custTocPartSize").value || "12",
      partNoSize: $("custPartNoSize").value || "26",
      partNameSize: $("custPartNameSize").value || "24",
      chapTitleSize: $("custChapTitleSize").value || "20",
      bodySize: $("custBodySize").value || "11",
      firstLetterSize: $("custFirstLetterSize").value || "18",
      subChapSize: $("custSubChapSize").value || "14",
      bodyFont: $("custBodyFont").value,
      pageMargin: $("custPageMargin").value || "20"
    };
  }

  function applyCustomCssVars() {
    const cfg = getBookConfig();
    const r = document.documentElement.style;
    r.setProperty("--title-font", cfg.titleFont);
    r.setProperty("--title-size", cfg.titleSize + "pt");
    r.setProperty("--sub-font", cfg.subFont);
    r.setProperty("--sub-size", cfg.subSize + "pt");
    r.setProperty("--author-size", cfg.authorSize + "pt");
    r.setProperty("--toc-link-color", cfg.tocLinkColor);
    r.setProperty("--toc-heading-size", cfg.tocHeadSize + "pt");
    r.setProperty("--toc-normal-size", cfg.tocNormalSize + "pt");
    r.setProperty("--toc-part-size", cfg.tocPartSize + "pt");
    r.setProperty("--part-no-size", cfg.partNoSize + "pt");
    r.setProperty("--part-name-size", cfg.partNameSize + "pt");
    r.setProperty("--chap-title-size", cfg.chapTitleSize + "pt");
    r.setProperty("--body-size", cfg.bodySize + "pt");
    r.setProperty("--first-letter-size", cfg.firstLetterSize + "pt");
    r.setProperty("--subchap-size", cfg.subChapSize + "pt");
    r.setProperty("--body-font", cfg.bodyFont);
  }

  function saveDraft() {
    const payload = {
      bookState,
      customSettings: {}
    };
    Object.keys(DEFAULT_CUSTOM_SETTINGS).forEach((k) => {
      if ($(k)) payload.customSettings[k] = $(k).value;
    });
    const json = JSON.stringify(payload);
    try { localStorage.setItem("bookmaker_pro_draft", json); } catch (e) {}
    if (global.AndroidBridge && global.AndroidBridge.saveDraft) {
      global.AndroidBridge.saveDraft(json);
    }
  }

  function loadDraft() {
    let json = "";
    if (global.AndroidBridge && global.AndroidBridge.loadDraft) {
      json = global.AndroidBridge.loadDraft();
    }
    if (!json) {
      try { json = localStorage.getItem("bookmaker_pro_draft") || ""; } catch (e) {}
    }
    if (!json) return false;
    try {
      const parsed = JSON.parse(json);
      if (parsed.customSettings) {
        Object.keys(parsed.customSettings).forEach((k) => {
          if ($(k)) $(k).value = parsed.customSettings[k];
        });
      }
      if (parsed.bookState) {
        bookState = parsed.bookState;
        return true;
      }
    } catch (e) {}
    return false;
  }

  // Wizard Steps Navigation
  function goToStep(stepId) {
    ["step-home", "step-title", "step-toc", "step-entry", "step-done"].forEach((id) => {
      $(id).style.display = id === stepId ? "block" : "none";
    });
    if (stepId === "step-title") {
      $("inpTitle").value = bookState.title || "";
      $("inpSubtitle").value = bookState.subtitle || "";
      $("inpAuthor").value = bookState.author || "";
    } else if (stepId === "step-toc") {
      renderTocList();
    } else if (stepId === "step-entry") {
      loadEntryIntoForm();
    }
  }

  function startNewBookWizard() {
    if (global.switchNav) global.switchNav("view-wizard");
    beginFreshBook();
  }

  function beginFreshBook() {
    if (bookState.toc.length > 0 || bookState.title) {
      if (!confirm("Start a brand new book? Unsaved changes to the previous draft will be replaced.")) return;
    }
    bookState = {
      title: "",
      subtitle: "",
      author: "",
      toc: [],
      currentIndex: 0,
      editorHtml: "",
      exportSource: "auto"
    };
    saveDraft();
    goToStep("step-title");
  }

  function resumeExistingBook() {
    if (!bookState.title && bookState.toc.length === 0) {
      notify("No saved draft found. Starting a new book.");
      goToStep("step-title");
      return;
    }
    if (bookState.toc.length > 0) goToStep("step-entry");
    else goToStep("step-title");
  }

  function loadSampleBook() {
    bookState = {
      title: "THE ART OF CLEAR THINKING",
      subtitle: "A Practical Guide to Focus and Deep Work",
      author: "John R. Miller",
      currentIndex: 0,
      editorHtml: "",
      exportSource: "auto",
      toc: [
        { type: "normal", raw: "Preface", chapterTitle: "Preface", body: "Every great achievement begins with **clarity of thought**. This short book gives you practical tools to cut through distraction.", subtitles: [] },
        { type: "part", raw: "Part 1: The Foundation", partNo: "PART 1", partName: "The Foundation" },
        {
          type: "normal",
          raw: "Chapter 1: Why Focus Matters",
          chapterTitle: "Chapter 1: Why Focus Matters",
          body: "# The Noise Around Us\nModern life fills every quiet moment with alerts. When you reclaim your attention, you reclaim your time.\n* Eliminate shallow tasks\n* Protect your morning hour",
          subtitles: [
            { title: "1.1 Creating a Deep Work Routine", body: "Start with **90 minutes** of uninterrupted focus every morning before checking messages." }
          ]
        },
        { type: "normal", raw: "Conclusion", chapterTitle: "Conclusion", body: "Consistency beats intensity. Keep your rules simple and apply them every single day.", subtitles: [] }
      ]
    };
    saveDraft();
    goToStep("step-done");
    notify("Sample book loaded!");
  }

  function saveTitleStep() {
    const title = $("inpTitle").value.trim();
    if (!title) {
      notify("Please enter a Book Title.");
      $("inpTitle").focus();
      return;
    }
    bookState.title = title;
    bookState.subtitle = $("inpSubtitle").value.trim();
    bookState.author = $("inpAuthor").value.trim();
    saveDraft();
    goToStep("step-toc");
  }

  function parsePartLine(line) {
    const m = line.match(/^(part\s+[\w\d]+)\s*[:.\-–—]?\s*(.*)$/i);
    if (m) {
      return { partNo: m[1].toUpperCase(), partName: (m[2] || "").trim() };
    }
    return { partNo: line.toUpperCase(), partName: "" };
  }

  function makeTocObject(rawText, forceType) {
    const clean = rawText.trim();
    const isPart = forceType === "part" || (forceType !== "normal" && /^part\s+/i.test(clean));
    if (isPart) {
      const p = parsePartLine(clean);
      return {
        type: "part",
        raw: clean,
        partNo: p.partNo,
        partName: p.partName
      };
    }
    return {
      type: "normal",
      raw: clean,
      chapterTitle: clean,
      body: "",
      subtitles: []
    };
  }

  function addTocEntry(type) {
    const val = $("tocSingleInput").value.trim();
    if (!val) {
      notify("Please type a chapter, section, or part name.");
      return;
    }
    bookState.toc.push(makeTocObject(val, type));
    $("tocSingleInput").value = "";
    saveDraft();
    renderTocList();
  }

  function importTocLines() {
    const lines = $("tocBulkInput").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) {
      notify("Please paste at least one line.");
      return;
    }
    lines.forEach((line) => {
      bookState.toc.push(makeTocObject(line, "auto"));
    });
    $("tocBulkInput").value = "";
    saveDraft();
    renderTocList();
  }

  function renderTocList() {
    $("tocCount").textContent = bookState.toc.length;
    const box = $("tocEntriesList");
    if (!bookState.toc.length) {
      box.innerHTML = `<p class="hint">No items added yet. Add Introduction, Parts, Chapters, etc. in exact sequence.</p>`;
      return;
    }
    box.innerHTML = bookState.toc.map((item, idx) => {
      const isPart = item.type === "part";
      const label = isPart ? `${item.partNo}${item.partName ? ": " + item.partName : ""}` : item.chapterTitle;
      return `
        <div class="toc-builder-row ${isPart ? "is-part" : ""}">
          <div style="flex:1;">
            <span class="badge ${isPart ? "badge-part" : ""}">${isPart ? "PART" : "CHAPTER/SEC"}</span>
            <span style="font-size:0.84rem; font-weight:${isPart ? "700" : "500"}; margin-left:5px;">${escapeHtml(label)}</span>
          </div>
          <div style="display:flex; gap:4px;">
            <button class="btn btn-light btn-sm" onclick="moveToc(${idx}, -1)">↑</button>
            <button class="btn btn-light btn-sm" onclick="moveToc(${idx}, 1)">↓</button>
            <button class="btn btn-danger btn-sm" onclick="removeToc(${idx})">✕</button>
          </div>
        </div>
      `;
    }).join("");
  }

  function moveToc(idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= bookState.toc.length) return;
    [bookState.toc[idx], bookState.toc[target]] = [bookState.toc[target], bookState.toc[idx]];
    saveDraft();
    renderTocList();
  }

  function removeToc(idx) {
    bookState.toc.splice(idx, 1);
    saveDraft();
    renderTocList();
  }

  function clearToc() {
    if (!bookState.toc.length) return;
    if (confirm("Clear all Table of Content entries?")) {
      bookState.toc = [];
      saveDraft();
      renderTocList();
    }
  }

  // Sequential Entry (Step 3)
  function startSequentialEntry() {
    if (!bookState.toc.length) {
      notify("Please add at least one item to the Table of Content.");
      return;
    }
    bookState.currentIndex = 0;
    goToStep("step-entry");
  }

  function loadEntryIntoForm() {
    const idx = bookState.currentIndex;
    const total = bookState.toc.length;
    if (idx < 0 || idx >= total) {
      goToStep("step-done");
      return;
    }

    const item = bookState.toc[idx];
    $("entryProgressText").textContent = `Item ${idx + 1} of ${total} (${item.type === "part" ? "Part Page" : "Chapter / Section"})`;
    $("subtitleInputCard").style.display = "none";

    if (item.type === "part") {
      $("partInputCard").style.display = "block";
      $("chapterInputCard").style.display = "none";
      $("inpPartNo").value = item.partNo || "";
      $("inpPartName").value = item.partName || "";
    } else {
      $("partInputCard").style.display = "none";
      $("chapterInputCard").style.display = "block";
      $("chapCardHeader").textContent = `Chapter / Section (${idx + 1}/${total})`;
      $("inpChapterHeading").value = item.chapterTitle || item.raw || "";
      $("inpChapterBody").value = item.body || "";
      $("btnNextChapter").textContent = idx === total - 1 ? "Finish Book ✓" : "Next Chapter →";
      renderSubtitlesSummary();
    }
  }

  function saveCurrentEntryToState() {
    const item = bookState.toc[bookState.currentIndex];
    if (!item) return;
    if (item.type === "part") {
      item.partNo = ($("inpPartNo").value.trim() || "PART").toUpperCase();
      item.partName = $("inpPartName").value.trim();
      item.raw = `${item.partNo}${item.partName ? ": " + item.partName : ""}`;
    } else {
      item.chapterTitle = $("inpChapterHeading").value.trim() || item.raw;
      item.body = $("inpChapterBody").value;
      if (!Array.isArray(item.subtitles)) item.subtitles = [];
    }
    saveDraft();
  }

  function saveCurrentEntryAndNext() {
    saveCurrentEntryToState();
    if (bookState.currentIndex < bookState.toc.length - 1) {
      bookState.currentIndex++;
      loadEntryIntoForm();
    } else {
      goToStep("step-done");
    }
  }

  function goPrevEntry() {
    saveCurrentEntryToState();
    if (bookState.currentIndex > 0) {
      bookState.currentIndex--;
      loadEntryIntoForm();
    } else {
      goToStep("step-toc");
    }
  }

  // Subtitles inside current chapter
  function openSubtitleBox() {
    saveCurrentEntryToState();
    $("inpSubTitleHeading").value = "";
    $("inpSubTitleBody").value = "";
    $("subtitleInputCard").style.display = "block";
    $("inpSubTitleHeading").focus();
  }

  function closeSubtitleBox() {
    $("subtitleInputCard").style.display = "none";
  }

  function saveSubtitleToCurrentChapter() {
    const subTitle = $("inpSubTitleHeading").value.trim();
    const subBody = $("inpSubTitleBody").value;
    if (!subTitle) {
      notify("Please enter a Subtitle heading.");
      return;
    }
    const item = bookState.toc[bookState.currentIndex];
    if (!Array.isArray(item.subtitles)) item.subtitles = [];
    item.subtitles.push({ title: subTitle, body: subBody });
    saveDraft();
    closeSubtitleBox();
    renderSubtitlesSummary();
    notify("Subtitle added on a new page!");
  }

  function deleteSubtitle(subIdx) {
    const item = bookState.toc[bookState.currentIndex];
    if (!item || !item.subtitles) return;
    item.subtitles.splice(subIdx, 1);
    saveDraft();
    renderSubtitlesSummary();
  }

  function renderSubtitlesSummary() {
    const item = bookState.toc[bookState.currentIndex];
    const box = $("subtitlesSummaryBox");
    if (!item || !item.subtitles || !item.subtitles.length) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = `
      <label>Subtitles in this Chapter (${item.subtitles.length}):</label>
      ${item.subtitles.map((s, i) => `
        <div class="toc-builder-row" style="margin-bottom:4px;">
          <span style="font-size:0.8rem; font-weight:600;">${i + 1}. ${escapeHtml(s.title)}</span>
          <button class="btn btn-danger btn-sm" onclick="deleteSubtitle(${i})">Remove</button>
        </div>
      `).join("")}
    `;
  }

  function resetCustomSettings() {
    Object.keys(DEFAULT_CUSTOM_SETTINGS).forEach((k) => {
      if ($(k)) $(k).value = DEFAULT_CUSTOM_SETTINGS[k];
    });
    applyCustomCssVars();
    saveDraft();
    notify("Reset to default book formatting!");
  }

  // Expose API & global UI handlers
  global.BookApp = {
    getState: () => bookState,
    getConfig: getBookConfig,
    formatAiContent,
    escapeHtml,
    applyCustomCssVars,
    saveDraft,
    notify
  };

  Object.assign(global, {
    goToStep,
    startNewBookWizard,
    beginFreshBook,
    resumeExistingBook,
    loadSampleBook,
    saveTitleStep,
    addTocEntry,
    importTocLines,
    moveToc,
    removeToc,
    clearToc,
    startSequentialEntry,
    saveCurrentEntryAndNext,
    goPrevEntry,
    openSubtitleBox,
    closeSubtitleBox,
    saveSubtitleToCurrentChapter,
    deleteSubtitle,
    resetCustomSettings
  });

  // Auto-save customizer & live entry inputs
  Object.keys(DEFAULT_CUSTOM_SETTINGS).forEach((k) => {
    const el = $(k);
    if (el) {
      el.addEventListener("input", () => { applyCustomCssVars(); saveDraft(); });
      el.addEventListener("change", () => { applyCustomCssVars(); saveDraft(); });
    }
  });

  ["inpTitle", "inpSubtitle", "inpAuthor"].forEach((id) => {
    if ($(id)) {
      $(id).addEventListener("input", () => {
        bookState.title = $("inpTitle").value;
        bookState.subtitle = $("inpSubtitle").value;
        bookState.author = $("inpAuthor").value;
        saveDraft();
      });
    }
  });

  ["inpChapterHeading", "inpChapterBody", "inpPartNo", "inpPartName"].forEach((id) => {
    if ($(id)) {
      $(id).addEventListener("input", saveCurrentEntryToState);
    }
  });

  // Init
  loadDraft();
  applyCustomCssVars();
})(window);
