import '../pwa/validation';
import { BlobReader, configure, ZipReader, ZipWriter, type FileEntry } from '@zip.js/zip.js';
import { maxReceiptBytes, prepareReceipt } from '../receipts/files';
import type { BackupLibrary, Receipt } from '../storage/purchases';
import type { ArchiveJob, ArchiveReply } from './archive';
import { validateManifest } from './manifest';

const compressedLimit = 250 * 1024 * 1024;
const expandedLimit = 500 * 1024 * 1024;
const entryLimit = 10_000;
const compressedMessage = 'The ZIP exceeds the 250 MiB compressed size limit.';
const expandedMessage = 'The ZIP exceeds the 500 MiB expanded size limit.';
const entriesMessage = 'The ZIP exceeds the 10,000-entry limit.';
const profileError = 'The ZIP contains an unsupported entry or invalid ZIP structure.';
const pathPattern = /^receipts\/[a-f0-9-]{36}$/;
const decoder = new TextDecoder('utf-8', { fatal: true });
configure({ chunkSize: 64 * 1024, maxWorkers: 1, useWebWorkers: false });

class ArchiveError extends Error {}

function send(reply: ArchiveReply) {
  self.postMessage(reply);
}

// zip.js reads the central directory as one range. Cap that read independently of payload sizes.
// The profile uses short ASCII paths, no comments and small timestamp extras.
class BackupReader extends BlobReader {
  override readUint8Array(offset: number, length: number) {
    if (length > 2 * 1024 * 1024) {
      throw new ArchiveError('The ZIP exceeds the supported ZIP metadata size.');
    }
    return super.readUint8Array(offset, length);
  }
}

function report(action: string, index: number, total: number) {
  if (index === total || index % 10 === 0) send({ progress: `${action} ${index} of ${total} receipts…` });
}

async function verifyReceipt(metadata: Omit<Receipt, 'blob'>, blob: Blob): Promise<Receipt> {
  if (!(blob instanceof Blob) || blob.size !== metadata.size) throw new ArchiveError('A receipt has an incorrect size.');
  const prepared = await prepareReceipt(new File([blob], metadata.name));
  if (!prepared.ok || prepared.receipt.type !== metadata.type || prepared.receipt.sha256 !== metadata.sha256) {
    throw new ArchiveError('A receipt has an invalid signature, type or checksum.');
  }
  return { ...metadata, blob: blob.slice(0, blob.size, metadata.type) };
}

async function exportArchive(library: BackupLibrary) {
  if (library.receipts.length + 1 > entryLimit) throw new ArchiveError(entriesMessage);
  const manifest = validateManifest({
    format: 'returnwindow', version: 1, purchases: library.purchases,
    receipts: library.receipts.map(({ blob: _blob, ...receipt }) => receipt),
  });
  const json = new Blob([JSON.stringify(manifest)]);
  if (manifest.receipts.reduce((size, receipt) => size + receipt.size, json.size) > expandedLimit) {
    throw new ArchiveError(expandedMessage);
  }
  let total = 0;
  const chunks: Blob[] = [];
  const writer = new ZipWriter(new WritableStream<Uint8Array<ArrayBuffer>>({
    write(chunk) {
      total += chunk.byteLength;
      if (total > compressedLimit) throw new ArchiveError(compressedMessage);
      chunks.push(new Blob([chunk]));
    },
  }), { zip64: false });
  await writer.add('manifest.json', new BlobReader(json));
  for (const [index, receipt] of library.receipts.entries()) {
    report('Writing', index, library.receipts.length);
    await verifyReceipt(receipt, receipt.blob);
    await writer.add(`receipts/${receipt.id}`, new BlobReader(receipt.blob));
  }
  await writer.close();
  return new Blob(chunks, { type: 'application/zip' });
}

async function importArchive(file: Blob): Promise<BackupLibrary> {
  if (file.size > compressedLimit) throw new ArchiveError(compressedMessage);
  const reader = new ZipReader(new BackupReader(file), { strictness: 'strict' });
  try {
    const entries = new Map<string, FileEntry>();
    let declared = 0;
    for await (const entry of reader.getEntriesGenerator()) {
      if (entries.size >= entryLimit) throw new ArchiveError(entriesMessage);
      if (entry.directory || entry.symlink || entry.encrypted || entry.diskNumberStart || entry.zip64
          || ![0, 8].includes(entry.compressionMethod) || ((entry.rawBitFlag ?? 0) & ~0x080e)
          || entry.comment || decoder.decode(entry.rawFilename) !== entry.filename
          || (entry.filename !== 'manifest.json' && !pathPattern.test(entry.filename))
          || entries.has(entry.filename) || (entry.unixMode && ![0, 0o100000].includes(entry.unixMode & 0o170000))) {
        throw new ArchiveError(profileError);
      }
      declared += entry.uncompressedSize;
      if (declared > expandedLimit) throw new ArchiveError(expandedMessage);
      if (entry.filename !== 'manifest.json' && entry.uncompressedSize > maxReceiptBytes) {
        throw new ArchiveError('A receipt exceeds the 10 MiB receipt limit.');
      }
      entries.set(entry.filename, entry);
    }
    if (reader.digitalSignature || reader.comment.length || reader.warnings?.length) throw new ArchiveError(profileError);
    const manifestEntry = entries.get('manifest.json');
    if (!manifestEntry) throw new ArchiveError('The ZIP is missing its backup manifest.');
    let expanded = 0;
    const ranges = new Map<number, number>();
    async function extract(entry: FileEntry, cap: number) {
      let size = 0;
      let message: string | undefined;
      const chunks: Blob[] = [];
      const controller = new AbortController();
      try {
        await entry.getData(new WritableStream<Uint8Array<ArrayBuffer>>({
          write(chunk) {
            size += chunk.byteLength;
            expanded += chunk.byteLength;
            if (expanded > expandedLimit || size > cap) {
              message = expanded > expandedLimit ? expandedMessage : 'An entry expands beyond its declared size.';
              controller.abort();
              throw new ArchiveError(message);
            }
            chunks.push(new Blob([chunk]));
          },
        }), { signal: controller.signal, checkSignature: true, checkOverlappingEntry: true, strictness: 'strict' });
      } catch (error) {
        if (message) throw new ArchiveError(message);
        throw error;
      }
      if (size !== cap || entry.warnings?.length) throw new ArchiveError('A ZIP entry is damaged or has an incorrect size.');
      const local = entry.localDirectory;
      if (local && !entry.bitFlag?.dataDescriptor && (local.crc32 !== entry.crc32
        || local.compressedSize !== entry.compressedSize || local.uncompressedSize !== entry.uncompressedSize)) {
        throw new ArchiveError(profileError);
      }
      if (!local || local.extraFieldZip64 || local.bitFlag.dataDescriptor !== entry.bitFlag?.dataDescriptor) {
        throw new ArchiveError(profileError);
      }
      const descriptor = local.dataDescriptor;
      if (local.bitFlag.dataDescriptor && (!descriptor || descriptor.zip64)) throw new ArchiveError(profileError);
      const descriptorSize = descriptor ? 12 + (descriptor.signature ? 4 : 0) : 0;
      ranges.set(entry.offset, local.dataOffset + entry.compressedSize + descriptorSize);
      return new Blob(chunks);
    }
    let input: unknown;
    try {
      const manifestBlob = await extract(manifestEntry, manifestEntry.uncompressedSize);
      // Decode in bounded slices before the necessarily whole-document JSON parse.
      const stream = manifestBlob.stream().pipeThrough(new TextDecoderStream('utf-8', { fatal: true }));
      const parts: string[] = [];
      const textReader = stream.getReader();
      while (true) {
        const { done, value } = await textReader.read();
        if (done) break;
        parts.push(value);
      }
      input = JSON.parse(parts.join(''));
    } catch (error) {
      if (error instanceof ArchiveError) throw error;
      throw new ArchiveError('The backup manifest is corrupt or unreadable.');
    }
    let manifest: ReturnType<typeof validateManifest>;
    try {
      manifest = validateManifest(input);
    } catch (error) {
      throw new ArchiveError(error instanceof Error ? error.message : 'Invalid backup manifest.');
    }
    if (entries.size !== manifest.receipts.length + 1) {
      throw new ArchiveError('The backup has missing or extra receipt files.');
    }
    const receipts: Receipt[] = [];
    for (const [index, receipt] of manifest.receipts.entries()) {
      report('Checking', index, manifest.receipts.length);
      const entry = entries.get(`receipts/${receipt.id}`);
      if (!entry) throw new ArchiveError('The backup is missing a referenced receipt file.');
      if (entry.uncompressedSize !== receipt.size) throw new ArchiveError('A receipt has an incorrect size.');
      receipts.push(await verifyReceipt(receipt, await extract(entry, receipt.size)));
    }
    let end = 0;
    for (const [start, next] of [...ranges].sort(([a], [b]) => a - b)) {
      if (start !== end || next <= start) throw new ArchiveError(profileError);
      end = next;
    }
    if (ranges.size !== entries.size || end !== reader.directoryOffset) throw new ArchiveError(profileError);
    return { purchases: manifest.purchases, receipts };
  } finally {
    await reader.close();
  }
}

self.onmessage = async ({ data }: MessageEvent<ArchiveJob>) => {
  try {
    send({ result: data.kind === 'import' ? await importArchive(data.file) : await exportArchive(data.library) });
  } catch (error) {
    if (data.kind === 'export') {
      const message = error instanceof Error ? error.message : 'Could not create the backup.';
      const exceedsLimit = [compressedMessage, expandedMessage, entriesMessage].includes(message);
      send({ error: exceedsLimit ? `${message} Split backups are unavailable.` : `${message} Check your library and try again.` });
    } else {
      send({ error: error instanceof ArchiveError ? error.message : 'The backup ZIP is corrupt, truncated, or unsupported.' });
    }
  }
};
