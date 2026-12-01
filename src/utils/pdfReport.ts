/**
 * Lightweight, dependency-free PDF 1.4 Report Generator.
 * Produces real downloadable .pdf binary files reflecting active filters and database records.
 */

function toAsciiPdfSafe(text: string): string {
  return String(text ?? '')
    .replace(/₹/g, 'INR ')
    .replace(/€/g, 'EUR ')
    .replace(/£/g, 'GBP ')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(text: string): string {
  return toAsciiPdfSafe(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function buildPdfBytes(pagesLines: string[][]): Uint8Array {
  // PDF objects:
  // 1: Catalog
  // 2: Pages
  // 3: Font Helvetica
  // 4: Font Helvetica-Bold
  // 5..: Page + Content stream pairs
  const objects: string[] = [];

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageIds: number[] = [];
  let nextObjId = 5;
  const pageObjects: string[] = [];

  pagesLines.forEach((lines) => {
    const pageObjId = nextObjId++;
    const contentObjId = nextObjId++;
    pageIds.push(pageObjId);

    const streamOps: string[] = ['BT'];
    let y = 760;

    lines.forEach((rawLine, idx) => {
      if (y < 52) return;
      const isTitle = idx === 0;
      const isSection = rawLine.startsWith('=== ') || rawLine.startsWith('--- ');
      const font = isTitle || isSection ? '/F2' : '/F1';
      const fontSize = isTitle ? 16 : isSection ? 11 : 9.5;
      const cleanLine = rawLine.replace(/^===\s*/, '').replace(/^---\s*/, '');

      streamOps.push(`${font} ${fontSize} Tf`);
      streamOps.push(`1 0 0 1 44 ${y} Tm`);
      streamOps.push(`(${escapePdfString(cleanLine)}) Tj`);
      y -= isTitle ? 24 : isSection ? 18 : 14;
    });

    streamOps.push('ET');
    const streamStr = streamOps.join('\n');

    pageObjects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );
    pageObjects.push(
      `${contentObjId} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`
    );
  });

  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>\nendobj\n`
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n'
  );

  const allObjects = [...objects, ...pageObjects];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  allObjects.forEach((obj) => {
    offsets.push(pdf.length);
    pdf += obj;
  });

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${allObjects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= allObjects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${allObjects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const encoder = new TextEncoder();
  return encoder.encode(pdf);
}

export function downloadFinancialPdfReport(params: {
  filename: string;
  title: string;
  periodLabel: string;
  categoryFilterLabel: string;
  currency: string;
  summaryRows: Array<{ label: string; value: string }>;
  categoryRows: Array<{ category: string; amount: string; share: string; count: number }>;
  transactionRows: Array<{ date: string; type: string; title: string; category: string; amount: string }>;
}): void {
  const {
    filename,
    title,
    periodLabel,
    categoryFilterLabel,
    currency,
    summaryRows,
    categoryRows,
    transactionRows,
  } = params;

  const lines: string[] = [
    title,
    `Generated: ${new Date().toLocaleString('en-IN')} | Currency: ${currency}`,
    `Period: ${periodLabel} | Category Filter: ${categoryFilterLabel}`,
    '',
    '=== FINANCIAL SUMMARY',
    ...summaryRows.map((r) => `${r.label}: ${r.value}`),
    '',
    '=== CATEGORY-WISE SPENDING BREAKDOWN',
    ...categoryRows.map(
      (c) => `${c.category.padEnd(16, ' ')} | ${c.amount.padStart(12, ' ')} | ${c.share.padStart(5, ' ')} | ${c.count} txns`
    ),
    '',
    '=== TRANSACTIONS INCLUDED IN FILTER',
  ];

  if (transactionRows.length === 0) {
    lines.push('No matching transactions in the selected period/filter.');
  } else {
    transactionRows.slice(0, 120).forEach((t) => {
      const cleanTitle = t.title.slice(0, 34).padEnd(35, ' ');
      lines.push(
        `${t.date} | ${t.type.padEnd(7, ' ')} | ${cleanTitle} | ${t.category.padEnd(13, ' ')} | ${t.amount}`
      );
    });
  }

  // Paginate cleanly (~44 lines per page)
  const pages: string[][] = [];
  const linesPerPage = 44;
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([title]);

  const bytes = buildPdfBytes(pages);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
