import { liveQuery } from 'dexie';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import type { Purchase } from '../../domain/purchases';
import { downloadBlob, formatSize, isImage, prepareReceipt, safeDownloadName } from '../../receipts/files';
import { PurchaseConflict, ReceiptLimitReached, type PurchaseDatabase, type Receipt } from '../../storage/purchases';
import { protectOperation } from '../../pwa/updates';
import { Modal } from '../purchases/PurchaseForm';

const accept = 'image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf';
const typeLabels = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP', 'application/pdf': 'PDF' } as const;

function isQuotaError(error: unknown): boolean {
  const names = [error, (error as { inner?: unknown } | null)?.inner]
    .map(value => (value as { name?: unknown } | null)?.name);
  return names.includes('QuotaExceededError');
}

function attachError(error: unknown, name: string): string {
  if (error instanceof ReceiptLimitReached || error instanceof PurchaseConflict) return `${name} wasn’t added. ${error.message}`;
  if (isQuotaError(error)) {
    return `${name} wasn’t added because browser storage is full. Free up space on this device or remove other receipts, then try again.`;
  }
  return `${name} couldn’t be saved. Check that browser storage is available, then try again.`;
}

/** Temporary Blob URL for an image preview, revoked when the preview closes or changes. */
function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [blob]);
  return url;
}

export function ReceiptsDialog({ database, purchase, onDismiss }: {
  database: PurchaseDatabase; purchase: Purchase; onDismiss: () => void;
}) {
  const [receipts, setReceipts] = useState<Receipt[]>();
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [previewId, setPreviewId] = useState<string>();
  const [unreadable, setUnreadable] = useState(false);
  const [confirming, setConfirming] = useState<Receipt>();
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const subscription = liveQuery(() => database.listReceipts(purchase.id)).subscribe({
      next: value => {
        setReceipts(value);
        setLoadError('');
      },
      error: () => setLoadError('Could not load receipts. Check that browser storage is available, then close and reopen this dialog.'),
    });
    return () => subscription.unsubscribe();
  }, [database, purchase.id]);

  const preview = receipts?.find(receipt => receipt.id === previewId);
  const previewUrl = useObjectUrl(preview?.blob);
  const full = (receipts?.length ?? 0) >= 5;

  function focusLater(target: () => HTMLElement | null | undefined) {
    requestAnimationFrame(() => {
      const element = target();
      if (element instanceof HTMLButtonElement && !element.disabled) element.focus();
      else doneButton.current?.focus();
    });
  }

  async function attach(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length || busy) return;
    setBusy(true);
    setNotice('');
    setErrors([]);
    const refused: string[] = [];
    let added = 0;
    try {
      await protectOperation(async () => {
        for (const file of files) {
          const prepared = await prepareReceipt(file);
          if (!prepared.ok) {
            refused.push(prepared.message);
            continue;
          }
          try {
            await database.attachReceipt(purchase.id, prepared.receipt);
            added += 1;
          } catch (error) {
            refused.push(attachError(error, prepared.receipt.name));
          }
        }
      });
    } catch {
      refused.push('A receipt couldn’t be processed and wasn’t added. Try again, or choose another file.');
    } finally {
      setErrors(refused);
      setNotice(added ? `${added} receipt${added === 1 ? '' : 's'} added.` : '');
      setBusy(false);
      focusLater(() => chooseButton.current);
    }
  }

  async function remove() {
    if (!confirming || busy) return;
    setBusy(true);
    setErrors([]);
    try {
      const id = confirming.id;
      await protectOperation(() => database.removeReceipt(id));
      if (previewId === confirming.id) setPreviewId(undefined);
      setNotice('Receipt removed.');
      setConfirming(undefined);
      focusLater(() => chooseButton.current);
    } catch (error) {
      setErrors([error instanceof PurchaseConflict ? error.message : 'Could not remove the receipt. Try again.']);
    } finally {
      setBusy(false);
    }
  }

  function cancelRemove() {
    const id = confirming?.id;
    setConfirming(undefined);
    focusLater(() => document.getElementById(`remove-${id}`));
  }

  return <Modal title={`Receipts for ${purchase.name}`} busy={busy} onDismiss={onDismiss}>
    <p className="hint">JPEG, PNG, WebP or PDF · up to 10 MB each · 5 per purchase. Stored only on this device.</p>
    <p className="hint">PDFs are kept unchanged and can only be downloaded. ReturnWindow checks only that a PDF looks complete; whether it opens correctly, is undamaged or is safe is not checked.</p>
    <div role="status" className="notice">{notice}</div>
    {errors.length > 0 && <div role="alert" className="error"><ul className="receipt-errors">
      {errors.map((message, index) => <li key={index}>{message}</li>)}
    </ul></div>}
    {loadError ? <p role="alert" className="error">{loadError}</p> : !receipts ? <p role="status">Loading receipts…</p> : <>
      {receipts.length === 0 ? <p className="hint receipt-empty">No receipts yet.</p> :
        <ul className="receipt-list" aria-label="Attached receipts">{receipts.map(receipt => <li key={receipt.id}>
          <div className="receipt-meta">
            <span className="receipt-name">{receipt.name}</span>
            <span className="hint">{typeLabels[receipt.type]} · {formatSize(receipt.size)}</span>
          </div>
          <div className="row-actions">
            {isImage(receipt.type) && <button className="secondary" disabled={busy} aria-label={`Preview ${receipt.name}`}
              aria-pressed={previewId === receipt.id} onClick={() => {
                setUnreadable(false);
                setPreviewId(previewId === receipt.id ? undefined : receipt.id);
              }}>Preview</button>}
            <button className="secondary" disabled={busy} aria-label={`Download ${receipt.name}`}
              onClick={() => downloadBlob(receipt.blob, safeDownloadName(receipt.name, receipt.type))}>Download</button>
            <button id={`remove-${receipt.id}`} className="text-button danger-text" disabled={busy}
              aria-label={`Remove ${receipt.name}`} onClick={() => {
                setNotice('');
                setErrors([]);
                setConfirming(receipt);
              }}>Remove</button>
          </div>
        </li>)}</ul>}
      {confirming && <section className="confirm" aria-label="Confirm receipt removal">
        <p><strong>{confirming.name}</strong> will be permanently removed. The purchase stays.</p>
        <div className="actions">
          <button autoFocus className="secondary" disabled={busy} onClick={cancelRemove}>Cancel</button>
          <button className="danger" disabled={busy} onClick={remove}>{busy ? 'Removing…' : 'Remove receipt'}</button>
        </div>
      </section>}
      {preview && <figure className="receipt-preview">
        {unreadable ? <p className="error">This image can’t be displayed. It may be damaged. You can still download the original.</p>
          : previewUrl && <img src={previewUrl} alt={`Receipt ${preview.name}`} onError={() => setUnreadable(true)} />}
        <figcaption className="hint">{preview.name}</figcaption>
      </figure>}
      <input ref={picker} type="file" accept={accept} multiple hidden onChange={attach} />
      <input ref={camera} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={attach} />
      <div className="actions receipt-add">
        {full && <p className="hint">This purchase has 5 receipts, the maximum. Remove one to add another.</p>}
        <button ref={chooseButton} className="secondary" disabled={busy || full} onClick={() => picker.current?.click()}>
          {busy ? 'Working…' : 'Choose files'}
        </button>
        <button className="secondary" disabled={busy || full} onClick={() => camera.current?.click()}>Take photo</button>
      </div>
    </>}
    <div className="actions">
      <button ref={doneButton} disabled={busy} onClick={onDismiss}>Done</button>
    </div>
  </Modal>;
}
