import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { currencyCodes } from '../../domain/currencies';
import { localToday } from '../../domain/dates';
import {
  decimalSeparator, purchaseStates, toDraft, validatePurchase,
  type FieldErrors, type Purchase, type PurchaseDraft, type PurchaseFields,
} from '../../domain/purchases';

export function Modal({ title, busy, onDismiss, children }: {
  title: string; busy: boolean; onDismiss: () => void; children: ReactNode;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => {
      event.preventDefault();
      if (!busy) onDismiss();
    }}>
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}

export function PurchaseForm({ purchase, today, onSave, onDismiss }: {
  purchase?: Purchase; today: string; onSave: (fields: PurchaseFields) => Promise<void>; onDismiss: () => void;
}) {
  const [draft, setDraft] = useState(() => toDraft(today, purchase));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  function attributes(key: keyof PurchaseDraft) {
    return {
      id: key, name: key, value: draft[key], 'aria-invalid': Boolean(errors[key]),
      'aria-describedby': errors[key] ? `${key}-error` : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        setDraft(current => ({ ...current, [key]: event.target.value }));
        setErrors(current => ({ ...current, [key]: undefined }));
      },
    };
  }

  function field(key: keyof PurchaseDraft, label: string, input: ReactNode) {
    return <div className="field">
      <label htmlFor={key}>{label}</label>
      {input}
      {errors[key] && <span className="error" id={`${key}-error`}>{errors[key]}</span>}
    </div>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const result = validatePurchase(draft, localToday(), purchase?.purchaseDate);
    if (!result.fields) {
      setErrors(result.errors);
      const invalid = Object.keys(result.errors);
      const control = Array.from(form.current?.elements ?? []).find(element =>
        element instanceof HTMLElement && invalid.includes(element.id));
      if (control instanceof HTMLElement) control.focus();
      return;
    }
    setBusy(true);
    setSaveError('');
    try {
      await onSave(result.fields);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save this purchase.');
      setBusy(false);
    }
  }

  return <Modal title={purchase ? 'Edit purchase' : 'Add purchase'} busy={busy} onDismiss={onDismiss}>
    <form className="purchase-form" ref={form} noValidate onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>Purchase details</legend>
        <div className="form-grid">
          {field('name', 'Item name', <input {...attributes('name')} required autoFocus />)}
          {field('purchaseDate', 'Purchase date', <input {...attributes('purchaseDate')} type="date" required />)}
          {field('retailer', 'Retailer', <input {...attributes('retailer')} />)}
          {field('deliveryDate', 'Delivery date', <input {...attributes('deliveryDate')} type="date" />)}
          {field('priceAmount', 'Price', <input {...attributes('priceAmount')} inputMode="decimal" placeholder={`0${decimalSeparator}00`} />)}
          {field('currency', 'Currency', <select {...attributes('currency')}>
            <option value="">Select currency</option>
            {currencyCodes.map(code => <option key={code}>{code}</option>)}
          </select>)}
          {purchase && field('status', 'Purchase status', <select {...attributes('status')}>
            {purchaseStates.map(state => <option key={state} value={state}>{state[0].toUpperCase() + state.slice(1)}</option>)}
          </select>)}
          <div className="wide">{field('notes', 'Notes', <textarea {...attributes('notes')} rows={2} />)}</div>
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Return window</legend>
        <div className="form-grid">
          <div className="wide">{field('returnStart', 'Starts on', <select {...attributes('returnStart')}>
            <option value="purchase">Purchase date</option>
            <option value="delivery">Delivery date</option>
          </select>)}</div>
          {field('returnDays', 'Return period (days)', <input {...attributes('returnDays')} inputMode="numeric" />)}
          {field('returnDeadline', 'Exact return deadline', <input {...attributes('returnDeadline')} type="date" />)}
        </div>
        <p className="hint">An exact deadline takes priority over the return period.</p>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Warranty</legend>
        <div className="form-grid">
          {field('warrantyMonths', 'Duration (months)', <input {...attributes('warrantyMonths')} inputMode="numeric" />)}
          {field('warrantyEnd', 'Exact warranty end', <input {...attributes('warrantyEnd')} type="date" />)}
        </div>
        <p className="hint">An exact end date takes priority over the duration.</p>
      </fieldset>
      <p className="error" role="alert">{saveError}</p>
      <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={onDismiss}>Cancel</button>
        <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save purchase'}</button>
      </div>
    </form>
  </Modal>;
}
