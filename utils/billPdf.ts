import { Platform } from 'react-native';

export type BillFormValues = {
  invoiceNo: string;
  date: string;
  fromName: string;
  fromAddress: string;
  toName: string;
  toAddress: string;
  jobDescription: string;
  quantity: string;
  amountRate: string;
};

function escapeHtml(value: string) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseAmount(value: string) {
  const n = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}

export function formatBillAmount(value: number) {
  return `₹ ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatBillAmountPdf(value: number) {
  // Avoid ₹ glyph — some Android print WebViews render it as blank/tofu.
  return `Rs. ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function calcBillTotal(values: Pick<BillFormValues, 'quantity' | 'amountRate'>) {
  const qty = parseAmount(values.quantity);
  const rate = parseAmount(values.amountRate);
  if (qty > 0 && rate > 0) return qty * rate;
  return rate > 0 ? rate : 0;
}

/**
 * Invoice HTML for PDF.
 * Avoid CSS flex/grid — Android's print WebView often fails or renders blank with them.
 */
export function buildBillHtml(values: BillFormValues, labels: Record<string, string>) {
  const rate = parseAmount(values.amountRate);
  const amount = calcBillTotal(values);
  const qtyLabel = values.quantity.trim() || '-';
  const rateLabel = rate > 0 ? formatBillAmountPdf(rate) : values.amountRate.trim() || '-';
  const amountLabel = amount > 0 ? formatBillAmountPdf(amount) : '-';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(labels.invoiceTitle)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      color: #111;
      margin: 0;
      padding: 16px;
      font-size: 12px;
    }
    .title { text-align: center; font-size: 18px; font-weight: 700; margin: 0 0 4px; }
    .subtitle { text-align: center; font-size: 10px; color: #444; margin: 0 0 12px; }
    table.layout { width: 100%; border-collapse: collapse; }
    table.layout td, table.layout th {
      border: 1px solid #222;
      padding: 8px;
      vertical-align: top;
    }
    .name { font-size: 14px; font-weight: 700; margin-bottom: 4px; }
    .label { font-size: 10px; color: #555; margin-bottom: 3px; }
    .value { font-weight: 700; }
    .party-label { font-size: 10px; font-weight: 700; margin-bottom: 4px; }
    .party-name { font-size: 13px; font-weight: 700; margin-bottom: 4px; }
    table.items { width: 100%; border-collapse: collapse; margin-top: 0; }
    table.items th, table.items td {
      border: 1px solid #222;
      padding: 8px 6px;
      vertical-align: top;
    }
    table.items th { background: #f3f3f3; font-size: 10px; text-align: center; }
    .left { text-align: left; }
    .right { text-align: right; }
    .center { text-align: center; }
    .total-row td { font-weight: 700; }
    .sign { margin-top: 28px; font-weight: 700; font-size: 11px; }
    .muted { font-size: 10px; color: #555; }
  </style>
</head>
<body>
  <div class="title">${escapeHtml(labels.invoiceTitle)}</div>
  <div class="subtitle">${escapeHtml(labels.originalForRecipient)}</div>

  <table class="layout">
    <tr>
      <td width="55%">
        <div class="name">${escapeHtml(values.fromName)}</div>
        <div>${escapeHtml(values.fromAddress).replace(/\n/g, '<br/>')}</div>
      </td>
      <td width="45%">
        <div class="label">${escapeHtml(labels.invoiceNo)}</div>
        <div class="value">${escapeHtml(values.invoiceNo)}</div>
        <br/>
        <div class="label">${escapeHtml(labels.date)}</div>
        <div class="value">${escapeHtml(values.date)}</div>
        <br/>
        <div class="label">${escapeHtml(labels.jobDescription)}</div>
        <div class="value">${escapeHtml(values.jobDescription)}</div>
      </td>
    </tr>
    <tr>
      <td colspan="2">
        <div class="party-label">${escapeHtml(labels.buyer)}</div>
        <div class="party-name">${escapeHtml(values.toName)}</div>
        <div>${escapeHtml(values.toAddress).replace(/\n/g, '<br/>')}</div>
      </td>
    </tr>
  </table>

  <table class="items">
    <thead>
      <tr>
        <th style="width:8%">${escapeHtml(labels.siNo)}</th>
        <th class="left">${escapeHtml(labels.description)}</th>
        <th style="width:14%">${escapeHtml(labels.quantity)}</th>
        <th style="width:18%">${escapeHtml(labels.rate)}</th>
        <th style="width:18%">${escapeHtml(labels.amount)}</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="center">1</td>
        <td class="left">${escapeHtml(values.jobDescription)}</td>
        <td class="center">${escapeHtml(qtyLabel)}</td>
        <td class="right">${rateLabel}</td>
        <td class="right">${amountLabel}</td>
      </tr>
      <tr class="total-row">
        <td colspan="2" class="right">${escapeHtml(labels.total)}</td>
        <td class="center">${escapeHtml(qtyLabel)}</td>
        <td></td>
        <td class="right">${amountLabel}</td>
      </tr>
    </tbody>
  </table>

  <table class="layout">
    <tr>
      <td width="55%" class="muted">${escapeHtml(labels.eoe)}</td>
      <td width="45%" class="right">
        <div>${escapeHtml(labels.forLabel)} ${escapeHtml(values.fromName)}</div>
        <div class="sign">${escapeHtml(labels.authorisedSignatory)}</div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

type PrintModule = {
  printToFileAsync: (options: { html: string; base64?: boolean; width?: number; height?: number }) => Promise<{ uri: string }>;
  printAsync?: (options: { html: string }) => Promise<void>;
};

type SharingModule = {
  isAvailableAsync: () => Promise<boolean>;
  shareAsync: (
    uri: string,
    options?: { mimeType?: string; dialogTitle?: string; UTI?: string }
  ) => Promise<void>;
};

type FileSystemModule = {
  cacheDirectory: string | null;
  copyAsync: (options: { from: string; to: string }) => Promise<void>;
  writeAsStringAsync?: (
    fileUri: string,
    contents: string,
    options?: { encoding?: string }
  ) => Promise<void>;
};

function getPrint(): PrintModule | null {
  try {
    return require('expo-print') as PrintModule;
  } catch {
    return null;
  }
}

function getSharing(): SharingModule | null {
  try {
    return require('expo-sharing') as SharingModule;
  } catch {
    return null;
  }
}

function getFileSystem(): FileSystemModule | null {
  try {
    // SDK 54+ often exposes APIs under /legacy for copyAsync + cacheDirectory.
    return require('expo-file-system/legacy') as FileSystemModule;
  } catch {
    try {
      return require('expo-file-system') as FileSystemModule;
    } catch {
      return null;
    }
  }
}

function triggerBrowserDownload(uri: string, filename: string) {
  if (typeof document === 'undefined') return false;
  const anchor = document.createElement('a');
  anchor.href = uri;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
}

function printHtmlInHiddenIframe(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('SHARE_UNAVAILABLE'));
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const cleanup = () => {
      try {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      } catch {
        // ignore
      }
    };

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      cleanup();
      reject(new Error('SHARE_UNAVAILABLE'));
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          cleanup();
          resolve();
        }, 1500);
      } catch {
        cleanup();
        reject(new Error('SHARE_UNAVAILABLE'));
      }
    }, 350);
  });
}

async function prepareShareUri(uri: string, filename: string): Promise<string> {
  const FileSystem = getFileSystem();
  if (!FileSystem?.cacheDirectory) return uri;

  const dest = `${FileSystem.cacheDirectory}${filename}`;
  try {
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  } catch {
    return uri;
  }
}

function billFilename(values: BillFormValues) {
  return `bill-${String(values.invoiceNo || 'invoice').replace(/[^\w.-]+/g, '_')}.pdf`;
}

/** PDF string escape for Helvetica WinAnsi-ish text (ASCII-safe invoice content). */
function pdfEscape(text: string) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E\n]/g, '?');
}

function wrapPdfLines(text: string, maxChars: number) {
  const raw = String(text || '').replace(/\r/g, '').split('\n');
  const out: string[] = [];
  raw.forEach((line) => {
    const words = line.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      return;
    }
    let current = '';
    words.forEach((word) => {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= maxChars) {
        current = next;
      } else {
        if (current) out.push(current);
        current = word.length > maxChars ? word.slice(0, maxChars) : word;
      }
    });
    if (current) out.push(current);
  });
  return out.length ? out : [''];
}

/**
 * Minimal A4 PDF (no deps). Used on web because expo-print only opens window.print()
 * and jspdf's node build breaks Metro.
 */
function buildBillPdfBlob(values: BillFormValues, labels: Record<string, string>): Blob {
  const pageW = 595;
  const pageH = 842;
  const margin = 40;
  const rate = parseAmount(values.amountRate);
  const amount = calcBillTotal(values);
  const qtyLabel = values.quantity.trim() || '-';
  const rateLabel = rate > 0 ? formatBillAmountPdf(rate) : values.amountRate.trim() || '-';
  const amountLabel = amount > 0 ? formatBillAmountPdf(amount) : '-';

  type Cmd = string;
  const ops: Cmd[] = [];
  const text = (str: string, x: number, yFromTop: number, size: number, bold = false) => {
    const y = pageH - yFromTop;
    const font = bold ? 'F2' : 'F1';
    ops.push(`BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfEscape(str)}) Tj ET`);
  };

  let y = margin;
  text(labels.invoiceTitle || 'Invoice', pageW / 2 - 50, y + 8, 16, true);
  y += 22;
  text(labels.originalForRecipient || '', pageW / 2 - 70, y, 9, false);
  y += 20;

  text(values.fromName || '', margin, y, 12, true);
  y += 14;
  wrapPdfLines(values.fromAddress || '', 55).forEach((line) => {
    text(line, margin, y, 10);
    y += 12;
  });
  y += 8;
  text(`${labels.invoiceNo || 'Invoice No.'}: ${values.invoiceNo}`, margin, y, 10, true);
  y += 14;
  text(`${labels.date || 'Date'}: ${values.date}`, margin, y, 10);
  y += 18;

  text(labels.buyer || 'Buyer', margin, y, 9, true);
  y += 13;
  text(values.toName || '', margin, y, 11, true);
  y += 14;
  wrapPdfLines(values.toAddress || '', 70).forEach((line) => {
    text(line, margin, y, 10);
    y += 12;
  });
  y += 16;

  text(
    `${labels.siNo || '#'}  |  ${labels.description || 'Description'}  |  ${labels.quantity || 'Qty'}  |  ${labels.rate || 'Rate'}  |  ${labels.amount || 'Amount'}`,
    margin,
    y,
    9,
    true
  );
  y += 14;
  text('--------------------------------------------------------------------------------', margin, y, 9);
  y += 14;
  wrapPdfLines(values.jobDescription || '', 40).forEach((line, idx) => {
    if (idx === 0) {
      text(`1  ${line}`, margin, y, 10);
    } else {
      text(`   ${line}`, margin, y, 10);
    }
    y += 12;
  });
  text(`Qty: ${qtyLabel}    Rate: ${rateLabel}    Amount: ${amountLabel}`, margin, y + 4, 10, true);
  y += 22;
  text(`${labels.total || 'Total'}: ${amountLabel}`, margin, y, 12, true);
  y += 28;
  text(labels.eoe || '', margin, y, 9);
  y += 18;
  text(`${labels.forLabel || 'for'} ${values.fromName || ''}`, pageW - margin - 160, y, 10, true);
  y += 28;
  text(labels.authorisedSignatory || '', pageW - margin - 160, y, 10, true);

  const stream = ops.join('\n');
  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n`
  );
  objects.push(
    `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
  );
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj) => {
    offsets.push(pdf.length);
    pdf += obj;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

function billImageFilename(values: BillFormValues) {
  return `bill-${String(values.invoiceNo || 'invoice').replace(/[^\w.-]+/g, '_')}.png`;
}

/** Web: draw invoice to canvas PNG (PDF upload/print is unreliable in Expo web). */
async function createBillPngFileWeb(
  values: BillFormValues,
  labels: Record<string, string>
): Promise<{ uri: string; filename: string; mimeType: string }> {
  if (typeof document === 'undefined') {
    throw new Error('PDF_UNAVAILABLE');
  }

  const filename = billImageFilename(values);
  const rate = parseAmount(values.amountRate);
  const amount = calcBillTotal(values);
  const qtyLabel = values.quantity.trim() || '-';
  const rateLabel = rate > 0 ? formatBillAmountPdf(rate) : values.amountRate.trim() || '-';
  const amountLabel = amount > 0 ? formatBillAmountPdf(amount) : '-';

  const width = 720;
  const padding = 28;
  const lineGap = 18;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PDF_UNAVAILABLE');

  const wrap = (text: string, maxWidth: number, font: string) => {
    ctx.font = font;
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    words.forEach((word) => {
      const next = current ? `${current} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth) current = next;
      else {
        if (current) lines.push(current);
        current = word;
      }
    });
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  };

  // Pre-measure height
  let measureY = padding + 24;
  measureY += 28; // subtitle + gap
  measureY += 22 + wrap(values.fromAddress || '', width - padding * 2, '14px sans-serif').length * lineGap;
  measureY += 56; // invoice meta
  measureY += 22 + wrap(values.toAddress || '', width - padding * 2, '14px sans-serif').length * lineGap;
  measureY += 110; // table + total + sign
  const height = Math.max(920, measureY + 120);

  canvas.width = width;
  canvas.height = height;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#111111';
  ctx.textBaseline = 'top';

  let y = padding;
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(labels.invoiceTitle || 'Invoice', width / 2, y);
  y += 28;
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#555555';
  ctx.fillText(labels.originalForRecipient || '', width / 2, y);
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'left';
  y += 28;

  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1;
  const boxTop = y;
  const leftW = (width - padding * 2) * 0.55;
  const fromLines = wrap(values.fromAddress || '', leftW - 16, '14px sans-serif');
  const metaLines = [
    `${labels.invoiceNo || 'Invoice No.'}: ${values.invoiceNo}`,
    `${labels.date || 'Date'}: ${values.date}`,
    `${labels.jobDescription || 'Job'}: ${values.jobDescription}`,
  ];
  const boxH = Math.max(86, 36 + fromLines.length * lineGap, 20 + metaLines.length * lineGap);
  ctx.strokeRect(padding, boxTop, width - padding * 2, boxH);
  ctx.beginPath();
  ctx.moveTo(padding + leftW, boxTop);
  ctx.lineTo(padding + leftW, boxTop + boxH);
  ctx.stroke();

  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(values.fromName || '', padding + 10, boxTop + 10);
  ctx.font = '14px sans-serif';
  fromLines.forEach((line, i) => ctx.fillText(line, padding + 10, boxTop + 34 + i * lineGap));

  let my = boxTop + 10;
  metaLines.forEach((line) => {
    ctx.font = '13px sans-serif';
    const wrapped = wrap(line, width - padding * 2 - leftW - 16, '13px sans-serif');
    wrapped.forEach((wline) => {
      ctx.fillText(wline, padding + leftW + 10, my);
      my += lineGap;
    });
  });

  y = boxTop + boxH;
  const buyerLines = wrap(values.toAddress || '', width - padding * 2 - 16, '14px sans-serif');
  const buyerH = 48 + buyerLines.length * lineGap;
  ctx.strokeRect(padding, y, width - padding * 2, buyerH);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#555555';
  ctx.fillText(labels.buyer || 'Buyer', padding + 10, y + 10);
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(values.toName || '', padding + 10, y + 28);
  ctx.font = '14px sans-serif';
  buyerLines.forEach((line, i) => ctx.fillText(line, padding + 10, y + 50 + i * lineGap));
  y += buyerH;

  const colX = [padding, padding + 40, padding + 360, padding + 460, padding + 560, width - padding];
  const rowH = 34;
  ctx.fillStyle = '#f3f3f3';
  ctx.fillRect(padding, y, width - padding * 2, rowH);
  ctx.strokeRect(padding, y, width - padding * 2, rowH);
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 12px sans-serif';
  const headers = [
    labels.siNo || '#',
    labels.description || 'Description',
    labels.quantity || 'Qty',
    labels.rate || 'Rate',
    labels.amount || 'Amount',
  ];
  headers.forEach((h, i) => ctx.fillText(h, colX[i] + 6, y + 10));
  y += rowH;

  const descLines = wrap(values.jobDescription || '', colX[2] - colX[1] - 12, '13px sans-serif');
  const itemH = Math.max(rowH, 12 + descLines.length * lineGap);
  ctx.strokeRect(padding, y, width - padding * 2, itemH);
  ctx.font = '13px sans-serif';
  ctx.fillText('1', colX[0] + 6, y + 10);
  descLines.forEach((line, i) => ctx.fillText(line, colX[1] + 6, y + 10 + i * lineGap));
  ctx.fillText(qtyLabel, colX[2] + 6, y + 10);
  ctx.fillText(rateLabel, colX[3] + 6, y + 10);
  ctx.fillText(amountLabel, colX[4] + 6, y + 10);
  y += itemH;

  ctx.strokeRect(padding, y, width - padding * 2, rowH);
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(labels.total || 'Total', colX[1] + 6, y + 10);
  ctx.fillText(qtyLabel, colX[2] + 6, y + 10);
  ctx.fillText(amountLabel, colX[4] + 6, y + 10);
  y += rowH + 28;

  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#555555';
  ctx.fillText(labels.eoe || '', padding, y);
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${labels.forLabel || 'for'} ${values.fromName || ''}`, width - padding, y);
  ctx.fillText(labels.authorisedSignatory || '', width - padding, y + 28);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('PDF_UNAVAILABLE'));
    }, 'image/png');
  });

  const uri = URL.createObjectURL(blob);
  return { uri, filename, mimeType: 'image/png' };
}

export function billChatImageFilename(values: Pick<BillFormValues, 'invoiceNo'>) {
  return `bill-${String(values.invoiceNo || 'invoice').replace(/[^\w.-]+/g, '_')}.png`;
}

/**
 * Creates a chat-ready bill attachment as a PNG image (not PDF).
 * Production chat upload only allows image/audio.
 * Native apps should capture the invoice preview via view-shot instead —
 * RN Image cannot render SVG uploads (shows a blank bubble).
 */
export async function createBillChatMedia(
  values: BillFormValues,
  labels: Record<string, string>
): Promise<{ uri: string; filename: string; mimeType: string }> {
  if (Platform.OS === 'web') {
    return createBillPngFileWeb(values, labels);
  }
  throw new Error('PDF_UNAVAILABLE');
}

/** Creates a local PDF file and returns its URI (for chat upload / share). */
export async function createBillPdfFile(
  values: BillFormValues,
  labels: Record<string, string>
): Promise<{ uri: string; filename: string; mimeType: string }> {
  const filename = billFilename(values);

  // expo-print on web only opens the browser print dialog — never creates a file.
  if (Platform.OS === 'web') {
    const blob = buildBillPdfBlob(values, labels);
    return { uri: URL.createObjectURL(blob), filename, mimeType: 'application/pdf' };
  }

  const html = buildBillHtml(values, labels);
  const Print = getPrint();
  if (!Print?.printToFileAsync) {
    throw new Error('PDF_UNAVAILABLE');
  }

  const file = await Print.printToFileAsync({
    html,
    width: 595,
    height: 842,
  });
  if (!file?.uri) throw new Error('PDF_UNAVAILABLE');

  const uri = await prepareShareUri(file.uri, filename);
  return { uri, filename, mimeType: 'application/pdf' };
}

/** Creates a PDF and opens the system share/save sheet so the user can download it. */
export async function downloadBillPdf(
  values: BillFormValues,
  labels: Record<string, string>
): Promise<void> {
  const html = buildBillHtml(values, labels);
  const filename = billFilename(values);

  if (Platform.OS === 'web') {
    try {
      const created = await createBillPdfFile(values, labels);
      if (triggerBrowserDownload(created.uri, created.filename)) {
        return;
      }
    } catch {
      // Fall through to iframe print.
    }
    await printHtmlInHiddenIframe(html);
    return;
  }

  const Print = getPrint();
  if (!Print?.printToFileAsync && !Print?.printAsync) {
    throw new Error('PDF_UNAVAILABLE');
  }

  // Preferred path: create a PDF file, then open the native share sheet
  // so the user can Save to Files / Drive / Downloads.
  try {
    const created = await createBillPdfFile(values, labels);
    const Sharing = getSharing();
    if (Sharing && (await Sharing.isAvailableAsync())) {
      await Sharing.shareAsync(created.uri, {
        mimeType: 'application/pdf',
        dialogTitle: labels.invoiceTitle || 'Bill',
        UTI: 'com.adobe.pdf',
      });
      return;
    }
  } catch {
    // Fall through to print dialog.
  }

  // Fallback on phone: system print UI (Android/iOS can Save as PDF from here).
  if (typeof Print.printAsync === 'function') {
    await Print.printAsync({ html });
    return;
  }

  throw new Error('SHARE_UNAVAILABLE');
}
