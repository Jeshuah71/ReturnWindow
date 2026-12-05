import type { BackupLibrary } from '../storage/purchases';

export type ArchiveJob = { kind: 'export'; library: BackupLibrary } | { kind: 'import'; file: Blob };
export type ArchiveReply = { progress: string } | { error: string } | { result: Blob | BackupLibrary };

export function runArchive(job: { kind: 'import'; file: Blob }, signal: AbortSignal, progress: (text: string) => void): Promise<BackupLibrary>;
export function runArchive(job: { kind: 'export'; library: BackupLibrary }, signal: AbortSignal, progress: (text: string) => void): Promise<Blob>;
export function runArchive(job: ArchiveJob, signal: AbortSignal, progress: (text: string) => void) {
  signal.throwIfAborted();
  return new Promise<Blob | BackupLibrary>((resolve, reject) => {
    const worker = new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' });
    function finish() {
      worker.terminate();
      signal.removeEventListener('abort', cancel);
    }
    function cancel() {
      finish();
      reject(signal.reason);
    }
    function fail() {
      finish();
      reject(new Error('The backup worker could not finish. Try again.'));
    }
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({ data }: MessageEvent<ArchiveReply>) => {
      if ('progress' in data) {
        progress(data.progress);
        return;
      }
      finish();
      if ('error' in data) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    try {
      worker.postMessage(job);
    } catch {
      fail();
    }
  });
}
