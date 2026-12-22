(function (global) {
  "use strict";

  const encoder = new TextEncoder();

  // CRC32 lookup table for valid ZIP / EPUB packaging
  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildStoredZip(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = typeof file.data === "string" ? encoder.encode(file.data) : file.data;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes)
      const lh = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(lh);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true); // Store (uncompressed)
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(lh, 30).set(nameBytes);

      const lhBytes = new Uint8Array(lh);
      localParts.push(lhBytes, dataBytes);

      // Central Directory Header (46 bytes)
      const ch = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(ch);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(ch, 46).set(nameBytes);

      centralParts.push(new Uint8Array(ch));
      offset += lhBytes.length + dataBytes.length;
    }

    let cdSize = 0;
    centralParts.forEach((p) => { cdSize += p.length; });

    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + cdSize + 22;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) { out.set(p, pos); pos += p.length; }
    for (const p of centralParts) { out.set(p, pos); pos += p.length; }
    out.set(new Uint8Array(eocd), pos);
    return out;
  }

  function bytesToBase64(bytes) {
    let binary = "";
    const chunk = 8192;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function escXml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function wrapXhtml(title, bodyHtml) {
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css" />
</head>
<body>
${bodyHtml}
</body>
</html>`;
  }

  function buildEpubBase64(bookData, cfg, formatBodyFn) {
    const css = `
body { font-family: ${cfg.bodyFont}; font-size: ${cfg.bodySize}pt; margin: 1.5em; color: #1e293b; line-height: 1.6; }
.cover { text-align: center; margin-top: 28%; }
.title { font-family: ${cfg.titleFont}; font-size: ${cfg.titleSize}pt; text-align: center; margin: 0 0 10pt 0; color: #0f172a; }
.subtitle { font-family: ${cfg.subFont}; font-size: ${cfg.subSize}pt; font-weight: bold; text-align: center; margin: 0 0 14pt 0; color: #1e293b; }
.author { font-family: Arial, sans-serif; font-size: ${cfg.authorSize}pt; font-style: italic; text-align: center; color: #334155; }
.toc-head { font-family: Arial, sans-serif; font-size: ${cfg.tocHeadSize}pt; font-weight: bold; text-align: center; margin: 0 0 16pt 0; }
nav ol { list-style: none; padding: 0; margin: 0; }
.toc-normal { font-family: Arial, sans-serif; font-size: ${cfg.tocNormalSize}pt; margin: 0; padding: 1.5pt 0; line-height: 1.4; }
.toc-part { font-family: Arial, sans-serif; font-size: ${cfg.tocPartSize}pt; font-weight: bold; margin: 14pt 0; line-height: 1.4; }
a.toc-link { color: ${cfg.tocLinkColor}; text-decoration: none; }
.part-wrap { text-align: center; margin-top: 32%; }
.part-no { font-family: Merriweather, Georgia, serif; font-size: ${cfg.partNoSize}pt; font-weight: bold; text-transform: uppercase; margin: 0 0 12pt 0; }
.part-name { font-family: Arial, sans-serif; font-size: ${cfg.partNameSize}pt; font-weight: bold; text-decoration: underline; margin: 0; }
.chap-head { font-family: Arial, sans-serif; font-size: ${cfg.chapTitleSize}pt; font-weight: bold; text-align: center; margin: 0 0 16pt 0; }
.sub-head { font-family: Arial, sans-serif; font-size: ${cfg.subChapSize}pt; font-weight: bold; text-align: left; margin: 0 0 12pt 0; }
.first-cap { font-size: ${cfg.firstLetterSize}pt; font-weight: bold; }
p { margin: 0 0 10pt 0; }
hr.end-rule { border: none; border-top: 1.5px solid #334155; margin: 18pt 0 0 0; }
`;

    const files = [];
    // 1. mimetype must be first and uncompressed
    files.push({ name: "mimetype", data: "application/epub+zip" });

    // 2. META-INF/container.xml
    files.push({
      name: "META-INF/container.xml",
      data: `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>`
    });

    files.push({ name: "OEBPS/style.css", data: css });

    const manifestItems = [
      `<item id="css" href="style.css" media-type="text/css" />`,
      `<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml" />`,
      `<item id="toc" href="toc.xhtml" media-type="application/xhtml+xml" properties="nav" />`
    ];
    const spineItems = [
      `<itemref idref="cover" />`,
      `<itemref idref="toc" />`
    ];

    // 3. Cover page
    const coverHtml = `<div class="cover">
  <h1 class="title">${escXml(bookData.title || "Untitled Book")}</h1>
  ${bookData.subtitle ? `<h2 class="subtitle">${escXml(bookData.subtitle)}</h2>` : ""}
  ${bookData.author ? `<p class="author">${escXml(bookData.author)}</p>` : ""}
</div>`;
    files.push({ name: "OEBPS/cover.xhtml", data: wrapXhtml(bookData.title || "Cover", coverHtml) });

    // 4. Build Content Chapters, Parts & Subtitles
    let tocListHtml = "";
    bookData.toc.forEach((entry, idx) => {
      const targetHref = `sec_${idx}.xhtml`;
      if (entry.type === "part") {
        const partLabel = `${entry.partNo || entry.raw}${entry.partName ? ": " + entry.partName : ""}`;
        tocListHtml += `<li class="toc-part"><a class="toc-link" href="${targetHref}">${escXml(partLabel)}</a></li>\n`;

        const pHtml = `<div class="part-wrap">
  <p class="part-no">${escXml((entry.partNo || entry.raw).toUpperCase())}</p>
  ${entry.partName ? `<p class="part-name">${escXml(entry.partName)}</p>` : ""}
</div>`;
        files.push({ name: `OEBPS/${targetHref}`, data: wrapXhtml(partLabel, pHtml) });
        manifestItems.push(`<item id="sec_${idx}" href="${targetHref}" media-type="application/xhtml+xml" />`);
        spineItems.push(`<itemref idref="sec_${idx}" />`);
      } else {
        const chTitle = entry.chapterTitle || entry.raw;
        tocListHtml += `<li class="toc-normal"><a class="toc-link" href="${targetHref}">${escXml(chTitle)}</a></li>\n`;

        const hasSubs = Array.isArray(entry.subtitles) && entry.subtitles.length > 0;
        const bodyFormatted = formatBodyFn(entry.body || "", true);
        const endLine = hasSubs ? "" : `<hr class="end-rule" />`;

        const chHtml = `<h1 class="chap-head">${escXml(chTitle)}</h1>
<div class="chap-body">${bodyFormatted}</div>
${endLine}`;
        files.push({ name: `OEBPS/${targetHref}`, data: wrapXhtml(chTitle, chHtml) });
        manifestItems.push(`<item id="sec_${idx}" href="${targetHref}" media-type="application/xhtml+xml" />`);
        spineItems.push(`<itemref idref="sec_${idx}" />`);

        if (hasSubs) {
          entry.subtitles.forEach((sub, sIdx) => {
            const subFile = `sec_${idx}_sub_${sIdx}.xhtml`;
            const isLastSub = sIdx === entry.subtitles.length - 1;
            const subBody = formatBodyFn(sub.body || "", false);
            const subHtml = `<h2 class="sub-head">${escXml(sub.title || "")}</h2>
<div class="sub-body">${subBody}</div>
${isLastSub ? `<hr class="end-rule" />` : ""}`;
            files.push({ name: `OEBPS/${subFile}`, data: wrapXhtml(sub.title || "Subtitle", subHtml) });
            manifestItems.push(`<item id="sec_${idx}_sub_${sIdx}" href="${subFile}" media-type="application/xhtml+xml" />`);
            spineItems.push(`<itemref idref="sec_${idx}_sub_${sIdx}" />`);
          });
        }
      }
    });

    // 5. Table of Content (EPUB 3 nav + clickable dark bluish-purple links + end rule)
    const tocBody = `<h1 class="toc-head">Table of Content</h1>
<nav epub:type="toc" id="toc">
  <ol>
    ${tocListHtml}
  </ol>
</nav>
<hr class="end-rule" />`;
    files.push({ name: "OEBPS/toc.xhtml", data: wrapXhtml("Table of Content", tocBody) });

    // 6. OPF Package File
    const nowIso = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const uid = "urn:uuid:bookmaker-pro-" + Date.now();
    const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${uid}</dc:identifier>
    <dc:title>${escXml(bookData.title || "Untitled Book")}</dc:title>
    <dc:creator>${escXml(bookData.author || "Author")}</dc:creator>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${nowIso}</meta>
  </metadata>
  <manifest>
    ${manifestItems.join("\n    ")}
  </manifest>
  <spine>
    ${spineItems.join("\n    ")}
  </spine>
</package>`;
    files.push({ name: "OEBPS/content.opf", data: opf });

    const zipBytes = buildStoredZip(files);
    return bytesToBase64(zipBytes);
  }

  global.BookEpubBuilder = {
    buildEpubBase64
  };
})(window);
