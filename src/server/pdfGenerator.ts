// ============================================================================
// PURE ZERO-DEPENDENCY MULTI-PAGE BRANDED PDF 1.4 GENERATOR
// Generates real binary %PDF-1.4 documents for Javed Electronics Expansion Reports
// ============================================================================

export interface PdfTableColumn {
  header: string;
  width: number; // in PDF points (total printable width = 515pt on A4)
  align?: 'left' | 'right';
}

export interface PdfDocumentMeta {
  brandTitle: string;
  reportTitle: string;
  planningId: string;
  versionNumber: number;
  approvalStatus: string;
  preparedBy: string;
  generatedAt: string;
  confidentialityNotice?: string;
}

function escapePdfText(raw: string): string {
  // Strip non-ASCII symbols cleanly for WinAnsi Helvetica encoding, replacing ₹ with Rs.
  const ascii = String(raw ?? '')
    .replace(/₹/g, 'Rs.')
    .replace(/[•·]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function truncateText(text: string, maxChars: number): string {
  const s = String(text ?? '');
  if (s.length <= maxChars) return s;
  return `${s.slice(0, Math.max(1, maxChars - 3))}...`;
}

export class BrandedPdfBuilder {
  private readonly pageWidth = 595.28; // A4 portrait
  private readonly pageHeight = 841.89;
  private readonly marginLeft = 40;
  private readonly marginRight = 40;
  private readonly contentWidth = 515.28;
  private readonly minY = 58;
  private pages: string[][] = [];
  private currentOps: string[] = [];
  private y = 0;
  private readonly meta: PdfDocumentMeta;

  constructor(meta: PdfDocumentMeta) {
    this.meta = meta;
    this.startNewPage(true);
  }

  private startNewPage(isFirstPage: boolean): void {
    if (this.currentOps.length > 0) {
      this.pages.push(this.currentOps);
    }
    this.currentOps = [];

    // Top dark slate brand banner
    const bannerH = isFirstPage ? 68 : 40;
    const bannerY = this.pageHeight - bannerH;
    this.currentOps.push(
      `0.059 0.090 0.165 rg`,
      `0 ${bannerY.toFixed(2)} ${this.pageWidth.toFixed(2)} ${bannerH.toFixed(2)} re f`
    );

    // Brand title
    this.currentOps.push(
      `1 1 1 rg`,
      `BT /F2 ${isFirstPage ? 15 : 11} Tf ${this.marginLeft} ${(this.pageHeight - (isFirstPage ? 28 : 24)).toFixed(2)} Td (${escapePdfText(this.meta.brandTitle)}) Tj ET`
    );

    if (isFirstPage) {
      this.currentOps.push(
        `0.78 0.84 0.92 rg`,
        `BT /F1 10 Tf ${this.marginLeft} ${(this.pageHeight - 46).toFixed(2)} Td (${escapePdfText(this.meta.reportTitle)}) Tj ET`
      );
      const rightTag = `${this.meta.planningId} | v${this.meta.versionNumber} | ${this.meta.approvalStatus.toUpperCase()}`;
      this.currentOps.push(
        `0.95 0.97 1 rg`,
        `BT /F2 8.5 Tf ${(this.pageWidth - this.marginRight - rightTag.length * 4.7).toFixed(2)} ${(this.pageHeight - 28).toFixed(2)} Td (${escapePdfText(rightTag)}) Tj ET`
      );

      // Metadata bar below banner
      const metaY = bannerY - 28;
      this.currentOps.push(
        `0.95 0.96 0.98 rg`,
        `${this.marginLeft} ${metaY.toFixed(2)} ${this.contentWidth.toFixed(2)} 22 re f`,
        `0.85 0.88 0.92 RG 0.5 w ${this.marginLeft} ${metaY.toFixed(2)} ${this.contentWidth.toFixed(2)} 22 re S`,
        `0.20 0.25 0.33 rg`,
        `BT /F1 8 Tf ${(this.marginLeft + 8).toFixed(2)} ${(metaY + 8).toFixed(2)} Td (${escapePdfText(
          `Prepared By: ${this.meta.preparedBy}  |  Generated: ${this.meta.generatedAt}  |  Status: ${this.meta.approvalStatus}`
        )}) Tj ET`
      );
      this.y = metaY - 16;
    } else {
      const rightSub = `${this.meta.reportTitle} (${this.meta.planningId} v${this.meta.versionNumber})`;
      this.currentOps.push(
        `0.80 0.86 0.94 rg`,
        `BT /F1 8 Tf ${(this.pageWidth - this.marginRight - rightSub.length * 4.2).toFixed(2)} ${(this.pageHeight - 24).toFixed(2)} Td (${escapePdfText(rightSub)}) Tj ET`
      );
      this.y = bannerY - 18;
    }
  }

  private ensureSpace(neededHeight: number): void {
    if (this.y - neededHeight < this.minY) {
      this.startNewPage(false);
    }
  }

  public addSectionTitle(title: string): void {
    this.ensureSpace(28);
    this.y -= 6;
    this.currentOps.push(
      `0.059 0.090 0.165 rg`,
      `BT /F2 11 Tf ${this.marginLeft} ${this.y.toFixed(2)} Td (${escapePdfText(title)}) Tj ET`,
      `0.82 0.85 0.90 RG 0.8 w ${this.marginLeft} ${(this.y - 4).toFixed(2)} m ${(this.marginLeft + this.contentWidth).toFixed(2)} ${(this.y - 4).toFixed(2)} l S`
    );
    this.y -= 18;
  }

  public addParagraph(text: string, fontSize = 8.5): void {
    const maxChars = Math.floor(this.contentWidth / (fontSize * 0.52));
    const words = String(text ?? '').split(/\s+/);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > maxChars) {
        if (current) lines.push(current);
        current = w;
      } else {
        current = (current + ' ' + w).trim();
      }
    }
    if (current) lines.push(current);

    for (const line of lines) {
      this.ensureSpace(fontSize + 5);
      this.currentOps.push(
        `0.20 0.25 0.33 rg`,
        `BT /F1 ${fontSize} Tf ${this.marginLeft} ${this.y.toFixed(2)} Td (${escapePdfText(line)}) Tj ET`
      );
      this.y -= fontSize + 4;
    }
    this.y -= 4;
  }

  public addKeyValueGrid(pairs: Array<{ label: string; value: string }>, columns = 2): void {
    const colW = this.contentWidth / columns;
    const rowH = 26;
    for (let i = 0; i < pairs.length; i += columns) {
      this.ensureSpace(rowH + 4);
      const rowY = this.y - rowH + 6;
      for (let c = 0; c < columns; c++) {
        const item = pairs[i + c];
        if (!item) continue;
        const x = this.marginLeft + c * colW;
        this.currentOps.push(
          `0.97 0.98 0.99 rg`,
          `${x.toFixed(2)} ${rowY.toFixed(2)} ${(colW - 6).toFixed(2)} ${rowH.toFixed(2)} re f`,
          `0.87 0.90 0.94 RG 0.5 w ${x.toFixed(2)} ${rowY.toFixed(2)} ${(colW - 6).toFixed(2)} ${rowH.toFixed(2)} re S`,
          `0.42 0.48 0.56 rg`,
          `BT /F1 7 Tf ${(x + 6).toFixed(2)} ${(rowY + 16).toFixed(2)} Td (${escapePdfText(truncateText(item.label, 42))}) Tj ET`,
          `0.06 0.09 0.16 rg`,
          `BT /F2 9 Tf ${(x + 6).toFixed(2)} ${(rowY + 5).toFixed(2)} Td (${escapePdfText(truncateText(item.value, 44))}) Tj ET`
        );
      }
      this.y -= rowH + 5;
    }
    this.y -= 4;
  }

  public addTable(columns: PdfTableColumn[], rows: string[][]): void {
    const rowH = 18;
    const drawHeader = () => {
      this.ensureSpace(rowH * 2);
      const topY = this.y - rowH + 4;
      this.currentOps.push(
        `0.12 0.16 0.24 rg`,
        `${this.marginLeft} ${topY.toFixed(2)} ${this.contentWidth.toFixed(2)} ${rowH.toFixed(2)} re f`
      );
      let cx = this.marginLeft;
      for (const col of columns) {
        const maxChars = Math.max(4, Math.floor((col.width - 8) / 4.4));
        const txt = truncateText(col.header, maxChars);
        const tx =
          col.align === 'right'
            ? cx + col.width - 5 - txt.length * 4.3
            : cx + 5;
        this.currentOps.push(
          `1 1 1 rg`,
          `BT /F2 7.5 Tf ${Math.max(cx + 3, tx).toFixed(2)} ${(topY + 6).toFixed(2)} Td (${escapePdfText(txt)}) Tj ET`
        );
        cx += col.width;
      }
      this.y -= rowH;
    };

    drawHeader();

    if (rows.length === 0) {
      this.ensureSpace(rowH);
      this.currentOps.push(
        `0.45 0.50 0.58 rg`,
        `BT /F1 8 Tf ${(this.marginLeft + 6).toFixed(2)} ${(this.y - 10).toFixed(2)} Td (No records entered yet.) Tj ET`
      );
      this.y -= rowH + 4;
      return;
    }

    rows.forEach((row, idx) => {
      if (this.y - rowH < this.minY) {
        this.startNewPage(false);
        drawHeader();
      }
      const rowY = this.y - rowH + 4;
      if (idx % 2 === 1) {
        this.currentOps.push(
          `0.97 0.98 0.99 rg`,
          `${this.marginLeft} ${rowY.toFixed(2)} ${this.contentWidth.toFixed(2)} ${rowH.toFixed(2)} re f`
        );
      }
      this.currentOps.push(
        `0.90 0.92 0.95 RG 0.4 w ${this.marginLeft} ${rowY.toFixed(2)} m ${(this.marginLeft + this.contentWidth).toFixed(2)} ${rowY.toFixed(2)} l S`
      );
      let cx = this.marginLeft;
      columns.forEach((col, cIdx) => {
        const val = String(row[cIdx] ?? '');
        const maxChars = Math.max(4, Math.floor((col.width - 8) / 4.2));
        const txt = truncateText(val, maxChars);
        const tx =
          col.align === 'right'
            ? cx + col.width - 5 - txt.length * 4.0
            : cx + 5;
        this.currentOps.push(
          `0.12 0.16 0.22 rg`,
          `BT /F1 7.5 Tf ${Math.max(cx + 3, tx).toFixed(2)} ${(rowY + 6).toFixed(2)} Td (${escapePdfText(txt)}) Tj ET`
        );
        cx += col.width;
      });
      this.y -= rowH;
    });
    this.y -= 8;
  }

  public build(): Buffer {
    if (this.currentOps.length > 0) {
      this.pages.push(this.currentOps);
      this.currentOps = [];
    }

    const totalPages = this.pages.length;
    const notice =
      this.meta.confidentialityNotice ||
      'Javed Electronics Quick Commerce - Confidential Business Expansion Document';

    // Append footer to every page
    const finalizedStreams = this.pages.map((ops, index) => {
      const footerOps = [
        `0.85 0.88 0.92 RG 0.5 w ${this.marginLeft} 42 m ${(this.marginLeft + this.contentWidth).toFixed(2)} 42 l S`,
        `0.45 0.50 0.58 rg`,
        `BT /F1 7.5 Tf ${this.marginLeft} 28 Td (${escapePdfText(notice)}) Tj ET`,
        `BT /F1 7.5 Tf ${(this.pageWidth - this.marginRight - 55).toFixed(2)} 28 Td (Page ${index + 1} of ${totalPages}) Tj ET`,
      ];
      return [...ops, ...footerOps].join('\n');
    });

    // Assemble PDF objects:
    // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
    // 5.. : pairs of Page obj + Content Stream obj
    const objects: string[] = [];
    objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    const pageObjNumbers: number[] = [];
    let nextObj = 5;
    for (let i = 0; i < finalizedStreams.length; i++) {
      pageObjNumbers.push(nextObj);
      nextObj += 2;
    }

    objects.push(
      `2 0 obj\n<< /Type /Pages /Kids [${pageObjNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${finalizedStreams.length} >>\nendobj\n`
    );
    objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
    objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

    finalizedStreams.forEach((streamContent, idx) => {
      const pageObjNum = pageObjNumbers[idx];
      const streamObjNum = pageObjNum + 1;
      const streamBytes = Buffer.byteLength(streamContent, 'utf8');
      objects.push(
        `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pageWidth.toFixed(2)} ${this.pageHeight.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObjNum} 0 R >>\nendobj\n`
      );
      objects.push(
        `${streamObjNum} 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamContent}\nendstream\nendobj\n`
      );
    });

    const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const chunks: Buffer[] = [Buffer.from(header, 'binary')];
    const offsets: number[] = [0];
    let currentOffset = chunks[0].length;

    for (const objStr of objects) {
      offsets.push(currentOffset);
      const buf = Buffer.from(objStr, 'utf8');
      chunks.push(buf);
      currentOffset += buf.length;
    }

    const xrefOffset = currentOffset;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
    chunks.push(Buffer.from(xref + trailer, 'utf8'));

    return Buffer.concat(chunks);
  }
}
