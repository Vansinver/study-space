"use strict";

// Local, print-ready image PDF, following the existing Fanzhi paper export.
window.accountingPDF = (() => {
  const width = 794;
  const height = 1123;
  const margin = 54;
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const scale = 2.8;
  const font = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  const ink = "#23253d";
  const muted = "#50566b";
  const purple = "#49339a";
  const encoder = new TextEncoder();

  function pdfFromImages(images) {
    const chunks = [], offsets = [0];
    let length = 0;
    function append(value) {
      const bytes = typeof value === "string" ? encoder.encode(value) : value;
      chunks.push(bytes);
      length += bytes.length;
    }
    function object(number, ...parts) {
      offsets[number] = length;
      append(number + " 0 obj\n");
      for (const part of parts) append(part);
      append("\nendobj\n");
    }
    append("%PDF-1.4\n%Fanzhi\n");
    object(1, "<< /Type /Catalog /Pages 2 0 R >>");
    object(2, "<< /Type /Pages /Count " + images.length + " /Kids ["
      + images.map((_, i) => (3 + i * 3) + " 0 R").join(" ") + "] >>");
    images.forEach(({ bytes, pixelsWide, pixelsHigh }, i) => {
      const page = 3 + i * 3, image = page + 1, stream = page + 2;
      object(page, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageWidth + " " + pageHeight
        + "] /Resources << /XObject << /Im0 " + image + " 0 R >> >> /Contents " + stream + " 0 R >>");
      object(image, "<< /Type /XObject /Subtype /Image /Width " + pixelsWide + " /Height " + pixelsHigh
        + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + bytes.length
        + " >>\nstream\n", bytes, "\nendstream");
      const content = "q\n" + pageWidth + " 0 0 " + pageHeight + " 0 0 cm\n/Im0 Do\nQ\n";
      object(stream, "<< /Length " + encoder.encode(content).length + " >>\nstream\n" + content + "endstream");
    });
    const xref = length;
    append("xref\n0 " + offsets.length + "\n0000000000 65535 f \n"
      + offsets.slice(1).map(n => String(n).padStart(10, "0") + " 00000 n \n").join("")
      + "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    return new Blob(chunks, { type: "application/pdf" });
  }

  function wrap(context, value, maxWidth) {
    const lines = [];
    for (const paragraph of String(value).split("\n")) {
      let line = "";
      for (const char of paragraph) {
        if (line && context.measureText(line + char).width > maxWidth) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
      lines.push(line);
    }
    return lines;
  }

  function makeDocument(title, subtitle, groups) {
    const images = [];
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    context.scale(scale, scale);
    let y;

    function printLine(value, x, baseline, size, color, bold = false) {
      context.fillStyle = color;
      context.font = (bold ? "bold " : "") + size + "px " + font;
      context.fillText(value, x, baseline);
    }
    function openPage() {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      printLine(title, margin, 73, 28, ink, true);
      printLine(subtitle, margin, 100, 15, muted);
      context.fillStyle = "#cbbdef";
      context.fillRect(margin, 118, width - margin * 2, 1.5);
      y = 142;
    }
    function closePage() {
      printLine("梵知会计学 · 一步一步", margin, height - 31, 13, muted);
      printLine(String(images.length + 1), width - margin - 16, height - 31, 13, muted);
      const encoded = canvas.toDataURL("image/jpeg", 0.96).split(",")[1];
      const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
      images.push({ bytes, pixelsWide: canvas.width, pixelsHigh: canvas.height });
    }
    function measureBlock(block) {
      return block.map(item => {
        if (item.table) {
          const weights = item.table.columnWeights || item.table.columns.map(() => 1);
          const total = weights.reduce((sum, weight) => sum + weight, 0);
          const widths = weights.map(weight => (width - margin * 2) * weight / total);
          context.font = "16px " + font;
          const rows = [item.table.columns, ...item.table.rows].map((row, rowIndex) => {
            let startColumn = 0;
            return row.map((cell, col) => {
              const span = item.table.spans?.[rowIndex - 1]?.[col] || 1;
              const endColumn = startColumn + span;
              const cellWidth = widths.slice(startColumn, endColumn).reduce((sum, value) => sum + value, 0);
              startColumn = endColumn;
              return { cellWidth, lines:wrap(context, cell, cellWidth - 14) };
            });
          });
          const rowHeights = rows.map(row => Math.max(...row.map(cell => cell.lines.length)) * 21 + 13);
          return { rows, rowHeights, height: rowHeights.reduce((a, b) => a + b, 0) + 10 };
        }
        if (item.space) return { space: item.space, height: item.space * 27 + 8 };
        const size = item.size || 17;
        context.font = (item.bold ? "bold " : "") + size + "px " + font;
        const lines = wrap(context, item.text, width - margin * 2);
        return { ...item, size, lines, height: lines.length * (size + 7) + 5 };
      });
    }
    function drawBlock(block) {
      for (const item of block) {
        if (item.rows) {
          let rowY = y;
          item.rows.forEach((row, rowIndex) => {
            const rowHeight = item.rowHeights[rowIndex];
            let x = margin;
            row.forEach(({cellWidth, lines}) => {
              if (rowIndex === 0) {
                context.fillStyle = "#f5f0fc";
                context.fillRect(x, rowY, cellWidth, rowHeight);
              }
              context.strokeStyle = "#bfc0d0";
              context.strokeRect(x, rowY, cellWidth, rowHeight);
              lines.forEach((line, i) => printLine(line, x + 7, rowY + 23 + i * 21, 16, ink, rowIndex === 0));
              x += cellWidth;
            });
            rowY += rowHeight;
          });
        } else if (item.space) {
          context.fillStyle = "#cbcbd7";
          for (let i = 1; i <= item.space; i++) context.fillRect(margin, y + i * 27, width - 2 * margin, 0.6);
        } else {
          item.lines.forEach((line, index) => printLine(line, margin, y + item.size + index * (item.size + 7), item.size, item.color || ink, item.bold));
        }
        y += item.height;
      }
    }
    openPage();
    for (const group of groups) {
      let repeatHeading = true;
      const heading = measureBlock(group.heading
        ? [{ text: group.heading, size: 19, bold: true, color: purple }]
        : group.introduction || []);
      const headingHeight = heading.reduce((sum, item) => sum + item.height, 0);
      for (const block of group.blocks) {
        const measured = measureBlock(block);
        const blockHeight = measured.reduce((sum, item) => sum + item.height, 0) + 13;
        if (blockHeight + headingHeight > height - 212) throw new Error("有一项内容超过一页，请缩短后再导出。");
        if (y + blockHeight + (repeatHeading ? headingHeight : 0) > height - 62) {
          closePage();
          openPage();
          repeatHeading = true;
        }
        if (repeatHeading) drawBlock(heading);
        repeatHeading = false;
        drawBlock(measured);
        y += 13;
      }
    }
    closePage();
    canvas.width = canvas.height = 0;
    return pdfFromImages(images);
  }

  function download(title, subtitle, groups) {
    const url = URL.createObjectURL(makeDocument(title, subtitle, groups));
    const link = document.createElement("a");
    link.href = url;
    link.download = title + ".pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return { download };
})();
