import Dexie from 'dexie';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { runArchive } from '../../backup/archive';
import { previewRestore, resolveRestore, type Choice, type Mode } from '../../backup/plan';
import { daysUntil, localToday } from '../../domain/dates';
import { downloadBlob } from '../../receipts/files';
import { PurchaseConflict, type PurchaseDatabase, type PurchaseSnapshot } from '../../storage/purchases';
import { protectOperation } from '../../pwa/updates';
import { Modal } from '../purchases/PurchaseForm';

function isQuotaError(error: unknown): boolean {
  // Chromium can abort at commit and carry the quota cause in the abort message.
  return (error instanceof Error && (error.name === 'QuotaExceededError'
    || (error.name === 'AbortError' && /^QuotaExceededError\b/.test(error.message))))
    || (error instanceof Dexie.BulkError && error.failures.some(isQuotaError));
}

type Preview = ReturnType<typeof previewRestore> & { token?: string };

export function Backup({ database, snapshot, today, reminderTarget }: {
  database: PurchaseDatabase; snapshot: PurchaseSnapshot; today: string; reminderTarget: HTMLElement | null;
}) {
  const [dialog, setDialog] = useState<'export' | 'import'>();
  const [preview, setPreview] = useState<Preview>();
  const [mode, setMode] = useState<Mode>('merge');
  const [choices, setChoices] = useState(new Map<string, Choice>());
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const operation = useRef<AbortController>(undefined);
  const exportAction = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => () => operation.current?.abort(), []);
  const baseline = snapshot.lastBackupDate ?? snapshot.firstPurchaseDate;
  const remind = snapshot.purchases.length > 0 && baseline && daysUntil(today, baseline) >= 30;

  function open(kind: 'export' | 'import', trigger: HTMLButtonElement) {
    opener.current = trigger;
    setNotice('');
    setError('');
    setDialog(kind);
    setPreview(undefined);
    setChoices(new Map());
    setMode('merge');
  }

  function close() {
    if (operation.current) {
      if (progress !== 'Recording backup date…') operation.current.abort();
      return;
    }
    setDialog(undefined);
    setPreview(undefined);
    requestAnimationFrame(() => {
      if (opener.current?.isConnected) opener.current.focus();
      else exportAction.current?.focus();
    });
  }

  async function run(message: string, work: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setError('');
    setProgress(message);
    try {
      await protectOperation(() => work(controller.signal));
    } catch (cause) {
      if (controller.signal.aborted) setError('Backup operation cancelled. Your library is unchanged.');
      else if (cause instanceof PurchaseConflict) {
        setPreview(undefined);
        setError('Your library changed since the preview. Choose the backup again to review the latest data.');
      } else if (isQuotaError(cause)) {
        setError('There is insufficient browser storage. Your library is unchanged. Free space or manage receipts and retry.');
      } else {
        setError(cause instanceof Error ? cause.message : 'The backup operation failed. Try again.');
      }
    } finally {
      operation.current = undefined;
      setProgress('');
    }
  }

  function exportBackup() {
    void run('Preparing backup…', async signal => {
      const library = await database.backupSnapshot();
      const file = await runArchive({ kind: 'export', library }, signal, setProgress);
      signal.throwIfAborted();
      downloadBlob(file, `returnwindow-${localToday()}.zip`);
      setProgress('Recording backup date…');
      try {
        await database.markBackupExport(localToday());
        setNotice('Backup download started.');
      } catch {
        setNotice('The backup download started, but the reminder date could not be saved.');
      }
      setDialog(undefined);
      requestAnimationFrame(() => exportAction.current?.focus());
    });
  }

  function importBackup(file: File) {
    setPreview(undefined);
    setMode('merge');
    setChoices(new Map());
    void run('Validating ZIP archive…', async signal => {
      const incoming = await runArchive({ kind: 'import', file }, signal, setProgress);
      const local = await database.backupSnapshot();
      signal.throwIfAborted();
      setPreview({ ...previewRestore(local, incoming), token: local.mutationToken });
    });
  }

  const plan = preview && resolveRestore(preview, mode, choices);

  function restore() {
    if (!preview || !plan?.writes) return;
    const { writes, counts } = plan;
    void run('Restoring purchases and receipts…', async signal => {
      try {
        await database.restoreBackup(writes, preview.token, localToday(), signal);
      } catch (cause) {
        if (signal.aborted || cause instanceof PurchaseConflict
          || isQuotaError(cause)) throw cause;
        throw new Error('Restore failed. Your purchases and receipts are unchanged. Try again.');
      }
      setPreview(undefined);
      setDialog(undefined);
      setNotice(`Restore complete. ${counts.added} added, ${counts.skipped} identical skipped, ${counts.replaced} replaced, ${counts.kept} conflicts kept local.`);
      requestAnimationFrame(() => opener.current?.focus());
    });
  }

  return <section className="library" aria-labelledby="backup-heading">
    <div className="library-head">
      <div><h3 id="backup-heading">Backup and restore</h3>
        <p className="hint">Save a ZIP copy of your purchases and receipts, or restore a saved copy.</p></div>
      <div className="row-actions">
        <button ref={exportAction} className="secondary" onClick={event => open('export', event.currentTarget)}>Export backup</button>
        <button className="secondary" onClick={event => open('import', event.currentTarget)}>Restore backup</button>
      </div>
    </div>
    {remind && reminderTarget && createPortal(
      <div className="callout"><span>It’s time to back up your purchases and receipts.</span>
        <button className="secondary" onClick={event => open('export', event.currentTarget)}>Back up now</button>
      </div>, reminderTarget)}
    <div role="status" className="notice">{notice}</div>
    {dialog && <Modal title={dialog === 'export' ? 'Export backup?' : 'Restore backup'} busy={false} onDismiss={close}>
      {dialog === 'export' ? <p>The ZIP contains all your purchases, personal data and receipts. It is unencrypted.
        Anyone with access to the file can read it.</p> : <label className="field">Backup ZIP file
        <input type="file" accept=".zip,application/zip" disabled={!!progress} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) importBackup(file);
        }} />
      </label>}
      {preview && <>
        <label className="field">Restore mode
          <select value={mode} disabled={!!progress} onChange={event => setMode(event.target.value === 'replace' ? 'replace' : 'merge')}>
            <option value="merge">Merge with existing purchases</option>
            <option value="replace">Replace all purchases and receipts</option>
          </select>
        </label>
        <p role="status">{preview.groups.filter(entry => !entry.previous && (mode === 'replace' || !entry.conflict)).length} to add,{' '}
          {preview.groups.filter(entry => entry.identical).length} identical,{' '}
          {preview.groups.filter(entry => entry.conflict).length} conflicting.
          {mode === 'replace' && ` Replace removes all ${preview.existing.size} existing purchase groups before restoring the archive. ${preview.absent} existing purchases are absent from the backup.`}
        </p>
        {preview.groups.filter(entry => entry.conflict).map(entry => <div className="field" key={entry.purchase.id}>
          <label htmlFor={mode === 'merge' ? `conflict-${entry.purchase.id}` : undefined}>
            {entry.purchase.name} ({entry.receipts.length} backup receipts)
            {entry.previous && ` · Existing group: ${entry.previous.purchase.name} (${entry.previous.receipts.length} receipts)`}
          </label>
          {entry.collisions.map(({ receipt, owner }) => <p className="hint" key={receipt.id}>
            Receipt “{receipt.name}” is currently owned by “{preview.existing.get(owner)?.purchase.name}”.
          </p>)}
          {mode === 'merge' && <select id={`conflict-${entry.purchase.id}`} disabled={!!progress}
            value={choices.get(entry.purchase.id) ?? ''} onChange={event => {
              const value = event.target.value;
              setChoices(current => {
                const next = new Map(current);
                if (value === 'local' || value === 'imported') next.set(entry.purchase.id, value);
                else next.delete(entry.purchase.id);
                return next;
              });
            }}>
            <option value="">Choose a resolution</option>
            <option value="local">Keep existing</option>
            <option value="imported">Use imported</option>
          </select>}
        </div>)}
        {plan?.error && <p role="status">{plan.error}</p>}
        {plan?.counts && <p role="status">{plan.counts.added} will be added, {plan.counts.skipped} identical will be skipped,{' '}
          {plan.counts.replaced} will be replaced, {plan.counts.kept} conflicts will be kept local.</p>}
      </>}
      <p role="status">{progress}</p>
      <p role="alert" className="error">{error}</p>
      <div className="actions">
        <button autoFocus className="secondary" disabled={progress === 'Recording backup date…'} onClick={close}>Cancel</button>
        {dialog === 'export' && <button disabled={!!progress} onClick={exportBackup}>Download backup ZIP</button>}
        {preview && <button className={mode === 'replace' ? 'danger' : undefined} disabled={!!progress || !plan?.writes}
          onClick={restore}>{mode === 'replace' ? 'Confirm replace' : 'Confirm merge'}</button>}
      </div>
    </Modal>}
  </section>;
}
