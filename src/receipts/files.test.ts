import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectReceiptType, formatSize, hasCompletePdfSignature, maxReceiptBytes, prepareReceipt, safeDownloadName } from './files';

const bytes = (...values: (number | string)[]) => new Uint8Array(values.flatMap(value =>
  typeof value === 'string' ? [...value].map(character => character.charCodeAt(0)) : [value]));

const png = bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13);
const jpeg = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 16);
const webp = bytes('RIFF', 4, 0, 0, 0, 'WEBPVP8 ');
const pdf = bytes('%PDF-1.7\n%%EOF');

describe('detectReceiptType', () => {
  it('identifies supported types by signature', () => {
    expect(detectReceiptType(jpeg)).toBe('image/jpeg');
    expect(detectReceiptType(png)).toBe('image/png');
    expect(detectReceiptType(webp)).toBe('image/webp');
    expect(detectReceiptType(pdf)).toBe('application/pdf');
  });

  it('rejects HEIC, RIFF non-WebP, truncated and text content', () => {
    expect(detectReceiptType(bytes(0, 0, 0, 0x18, 'ftypheic'))).toBeUndefined();
    expect(detectReceiptType(bytes('RIFF', 4, 0, 0, 0, 'WAVE'))).toBeUndefined();
    expect(detectReceiptType(bytes(0x89, 'PN'))).toBeUndefined();
    expect(detectReceiptType(bytes('hello'))).toBeUndefined();
    expect(detectReceiptType(new Uint8Array())).toBeUndefined();
  });
});

describe('hasCompletePdfSignature (EC-11, OD-33)', () => {
  it('accepts a versioned header with a final %%EOF marker and treats the body as opaque', () => {
    expect(hasCompletePdfSignature(bytes('%PDF-1.7\n%%EOF'))).toBe(true);
    expect(hasCompletePdfSignature(bytes('%PDF-2.0\n', 'not parsed', 0, 255, '\n%%EOF\r\n'))).toBe(true);
    expect(hasCompletePdfSignature(bytes('%PDF-1.4\n%%EOF\n', 'x'.repeat(1000)))).toBe(true);
  });

  it('refuses incomplete or unversioned headers', () => {
    for (const sample of ['%PDF-', '%PDF-1', '%PDF-1.', '%PDF-x.7\n%%EOF', '%PDF-1-7\n%%EOF', '%PDF%%EOF']) {
      expect(hasCompletePdfSignature(bytes(sample)), sample).toBe(false);
    }
  });

  it('refuses a missing or truncated end marker and one outside the final 1,024 bytes', () => {
    expect(hasCompletePdfSignature(bytes('%PDF-1.7\nbody'))).toBe(false);
    expect(hasCompletePdfSignature(bytes('%PDF-1.7\nbody\n%%EO'))).toBe(false);
    expect(hasCompletePdfSignature(bytes('%PDF-1.7%%EOF'))).toBe(true);
    expect(hasCompletePdfSignature(bytes('%PDF-1.7\n%%EOF\n', 'x'.repeat(1024)))).toBe(false);
  });
});

describe('prepareReceipt', () => {
  afterEach(() => vi.restoreAllMocks());

  it('refuses PDFs with an incomplete signature (EC-11)', async () => {
    for (const [name, content] of [['cut.pdf', bytes('%PDF-')], ['no-version.pdf', bytes('%PDF-\n%%EOF')], ['half.pdf', bytes('%PDF-1.7\n1 0 obj\n<<')]] as const) {
      const result = await prepareReceipt(new File([content], name, { type: 'application/pdf' }));
      expect(result).toMatchObject({ ok: false, message: expect.stringContaining(`${name} can’t be read because the PDF is incomplete`) });
    }
  });

  it('returns a plain-language refusal when SHA-256 hashing rejects (NFR-08)', async () => {
    vi.spyOn(crypto.subtle, 'digest').mockRejectedValueOnce(new DOMException('Injected', 'OperationError'));
    const result = await prepareReceipt(new File([png], 'scan.png'));
    expect(result).toEqual({ ok: false, message: expect.stringMatching(/^scan\.png couldn’t be checked.*Try again/) });
    expect((await prepareReceipt(new File([png], 'scan.png'))).ok).toBe(true);
  });

  it('ignores a misleading extension and declared type', async () => {
    const result = await prepareReceipt(new File([bytes('plain text')], 'receipt.jpg', { type: 'image/jpeg' }));
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('JPEG, PNG, WebP or PDF') });
  });

  it('accepts a PDF declared with another type, preserving name, bytes and digest', async () => {
    const pdf = bytes('%PDF-1.7\n', 0, 1, 254, 255, ' opaque body\n%%EOF\n');
    const result = await prepareReceipt(new File([pdf], 'Order #12.bin', { type: 'text/plain' }));
    if (!result.ok) throw new Error(result.message);
    expect(result.receipt).toMatchObject({ name: 'Order #12.bin', type: 'application/pdf', size: pdf.length });
    expect(new Uint8Array(await result.receipt.blob.arrayBuffer())).toEqual(pdf);
    const expected = new Uint8Array(await crypto.subtle.digest('SHA-256', pdf));
    expect(result.receipt.sha256).toBe(Array.from(expected, byte => byte.toString(16).padStart(2, '0')).join(''));
  });

  it('accepts exactly 10,485,760 bytes and refuses one more', async () => {
    const atLimit = new Uint8Array(maxReceiptBytes);
    atLimit.set(png);
    expect((await prepareReceipt(new File([atLimit], 'max.png'))).ok).toBe(true);
    const over = new Uint8Array(maxReceiptBytes + 1);
    over.set(png);
    expect(await prepareReceipt(new File([over], 'big.png'))).toMatchObject({ ok: false, message: expect.stringContaining('10 MB') });
  });

  it('refuses empty files and names nameless camera captures', async () => {
    expect((await prepareReceipt(new File([], 'empty.png'))).ok).toBe(false);
    const result = await prepareReceipt(new File([jpeg], ''));
    expect(result.ok && result.receipt.name).toBe('receipt.jpg');
  });
});

describe('safeDownloadName', () => {
  it('strips path, reserved and control characters', () => {
    expect(safeDownloadName('../etc/pass\u0000wd:?.pdf', 'application/pdf')).toBe('_etc_pass_wd_.pdf');
    expect(safeDownloadName('...', 'image/png')).toBe('receipt.png');
  });

  it('keeps a matching extension and appends the verified one otherwise', () => {
    expect(safeDownloadName('Scan.JPEG', 'image/jpeg')).toBe('Scan.JPEG');
    expect(safeDownloadName('invoice.html', 'application/pdf')).toBe('invoice.html.pdf');
    expect(safeDownloadName('photo', 'image/webp')).toBe('photo.webp');
  });
});

it('formats sizes', () => {
  expect(formatSize(512)).toBe('512 B');
  expect(formatSize(2048)).toBe('2 KB');
  expect(formatSize(maxReceiptBytes)).toBe('10.0 MB');
});
