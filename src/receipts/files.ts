export const maxReceiptBytes = 10_485_760;
export const maxReceiptsPerPurchase = 5;

export const receiptTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export type ReceiptType = typeof receiptTypes[number];

export type PreparedReceipt = { name: string; type: ReceiptType; size: number; sha256: string; blob: Blob };
export type PreparedResult = { ok: true; receipt: PreparedReceipt } | { ok: false; message: string };

const extensions: Record<ReceiptType, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
};

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0) {
  return bytes.length >= offset + signature.length && signature.every((byte, index) => bytes[offset + index] === byte);
}

const ascii = (text: string) => [...text].map(character => character.charCodeAt(0));

/** Identifies a receipt type from its leading bytes; the filename and declared type are ignored. */
export function detectReceiptType(bytes: Uint8Array): ReceiptType | undefined {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(bytes, ascii('%PDF-'))) return 'application/pdf';
  return undefined;
}

// ---- PDF signature check (EC-11, OD-33, ADR-003) ---------------------------------------------
// Accepted PDFs are opaque attachments: stored byte-for-byte and offered for download only. This bounded
// check reads at most the first 8 and last 1,024 bytes. It refuses an unversioned or truncated header and a
// file without a final `%%EOF` marker. It does not verify readability, structural integrity or safety.

const pdfTailWindow = 1024;
const pdfHeaderLength = 8; // `%PDF-` plus a `d.d` version
const pdfEndMarker = ascii('%%EOF');

/** True when the bytes carry a versioned `%PDF-d.d` header and a `%%EOF` marker within the last 1,024 bytes. */
export function hasCompletePdfSignature(bytes: Uint8Array): boolean {
  const digit = (value: number | undefined) => value !== undefined && value >= 0x30 && value <= 0x39;
  if (!startsWith(bytes, ascii('%PDF-')) || !digit(bytes[5]) || bytes[6] !== 0x2e || !digit(bytes[7])) return false;
  const lowest = Math.max(pdfHeaderLength, bytes.length - pdfTailWindow);
  for (let index = bytes.length - pdfEndMarker.length; index >= lowest; index -= 1) {
    if (startsWith(bytes, pdfEndMarker, index)) return true;
  }
  return false;
}

export function isImage(type: ReceiptType): boolean {
  return type !== 'application/pdf';
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Validates size and signature (PDFs stay opaque), then hashes the original bytes before any storage transaction opens. */
export async function prepareReceipt(file: File): Promise<PreparedResult> {
  const label = file.name || 'This file';
  if (file.size > maxReceiptBytes) {
    return { ok: false, message: `${label} is larger than the 10 MB receipt limit. Choose a smaller file.` };
  }
  if (file.size === 0) {
    return { ok: false, message: `${label} is empty and can’t be read. Choose another file.` };
  }
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, message: `${label} couldn’t be read. Choose the file again or pick another one.` };
  }
  const type = detectReceiptType(bytes);
  if (!type) {
    return {
      ok: false,
      message: `${label} isn’t a supported receipt. Receipts must be JPEG, PNG, WebP or PDF files (HEIC is not supported).`,
    };
  }
  if (type === 'application/pdf' && !hasCompletePdfSignature(bytes)) {
    return {
      ok: false,
      message: `${label} can’t be read because the PDF is incomplete or damaged, so it wasn’t added. Save or export the PDF again, then retry.`,
    };
  }
  let digest: Uint8Array;
  try {
    digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  } catch {
    return { ok: false, message: `${label} couldn’t be checked before saving, so it wasn’t added. Try again, or choose another file.` };
  }
  const sha256 = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  const name = file.name || `receipt.${extensions[type][0]}`;
  return { ok: true, receipt: { name, type, size: bytes.byteLength, sha256, blob: new Blob([bytes], { type }) } };
}

/** Removes path, control and reserved characters and guarantees an extension matching the verified type. */
export function safeDownloadName(name: string, type: ReceiptType): string {
  const cleaned = name
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '_')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, 150);
  const base = cleaned || 'receipt';
  const extension = base.includes('.') ? base.slice(base.lastIndexOf('.') + 1).toLowerCase() : '';
  return extensions[type].includes(extension) ? base : `${base}.${extensions[type][0]}`;
}

/** Hands a Blob to the browser's download manager, then revokes its temporary URL. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
