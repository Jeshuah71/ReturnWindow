import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { activateUpdate, canReload, type UpdateState } from './updates';

const disclosureKey = 'returnwindow:storage-disclosure';

function firstLaunch() {
  try {
    return localStorage.getItem(disclosureKey) !== 'seen';
  } catch {
    return true;
  }
}

export function PwaControls({ update }: { update?: UpdateState }) {
  const [attempt, setAttempt] = useState<'pending' | 'deferred'>();

  async function applyUpdate() {
    setAttempt('pending');
    try {
      if (await activateUpdate()) {
        // A delayed controller change can outlive the reservation. Let the user retry.
        window.setTimeout(() => setAttempt('deferred'), 6000);
        return;
      }
    } catch {
      // The waiting worker may have become unavailable since the notice appeared.
    }
    setAttempt('deferred');
  }

  return <>
    <section className="application-status" aria-label="Application status">
      <div role="status" className="notice">
        {update === 'ready' && 'Ready to use offline.'}
        {update === 'error' && 'Offline setup could not finish. Reload while online to try again.'}
        {update === 'waiting' && (!navigator.locks
          ? 'An update is ready. Finish your work and close all ReturnWindow tabs, then reopen the app.'
          : attempt === 'deferred'
          ? 'Update deferred. Finish drafts and operations in your other ReturnWindow tabs or close those tabs, then try again.'
          : 'An application update is ready. Save or close drafts in all ReturnWindow tabs before applying it.')}
        {update === 'reload' && 'ReturnWindow was updated. Finish any open work, then reload to use the new version.'}
      </div>
      {update === 'waiting' && navigator.locks && <button className="secondary" disabled={attempt === 'pending'} onClick={() => void applyUpdate()}>
        {attempt === 'pending' ? 'Checking open tabs…' : 'Apply update'}
      </button>}
      {update === 'reload' && <button className="secondary" onClick={() => {
        if (canReload()) window.location.reload();
      }}>Reload updated app</button>}
    </section>
  </>;
}

export function StorageSettings({ noticeTarget }: { noticeTarget: HTMLElement | null }) {
  const [disclosure, setDisclosure] = useState(firstLaunch);
  const [storage, setStorage] = useState('');
  const [firstVisit, setFirstVisit] = useState(disclosure);
  const toggle = useRef<HTMLButtonElement>(null);

  function dismiss() {
    try {
      localStorage.setItem(disclosureKey, 'seen');
    } catch {
      // The disclosure remains available when browser settings block localStorage.
    }
    setDisclosure(false);
    setFirstVisit(false);
  }

  async function requestPersistence() {
    if (!navigator.storage?.persist) {
      setStorage('This browser does not offer a storage protection request. Export backups to protect your data.');
      return;
    }
    try {
      const granted = await navigator.storage.persist();
      setStorage(granted
        ? 'This browser granted storage protection. You can still lose data if you clear browser or device data.'
        : 'This browser did not grant storage protection. It may remove the library when space is low. Export backups regularly.');
    } catch {
      setStorage('This browser could not check storage protection. Export backups regularly.');
    }
  }

  return <section className="library storage-card" aria-labelledby="privacy-heading">
    {firstVisit && noticeTarget && createPortal(
      <div className="callout"><span>Your library stays in this browser.</span>
        <a href="#privacy-heading" onClick={() => setDisclosure(true)}>Review storage and privacy</a>
      </div>, noticeTarget)}
    <h3 id="privacy-heading" tabIndex={-1}>Storage &amp; privacy</h3>
    <p className="hint">Local storage, data loss, and device security.</p>
    <button ref={toggle} className="secondary" aria-expanded={disclosure} aria-controls="storage-disclosure"
      onClick={() => disclosure ? dismiss() : setDisclosure(true)}>Storage and privacy</button>
    <div id="storage-disclosure" hidden={!disclosure}>
      <div className="disclosure-item">
        <h4>Where your data lives</h4>
        <p>Purchases and receipts stay in this browser on this device. ReturnWindow uploads nothing.
          No account is required. Other browsers and profiles have separate libraries.</p>
      </div>
      <div className="disclosure-item">
        <h4>Protect or remove your library</h4>
        <p>Use Export backup to save a copy. To delete everything, clear this site’s data in your browser settings.
          Clearing browser or device data, or browser eviction when space is low, can erase your library.</p>
        <p>The app has no encryption or lock and relies on browser and device security.</p>
      </div>
      <div className="row-actions">
        <button className="secondary" onClick={() => void requestPersistence()}>Request storage protection</button>
        <button className="text-button" onClick={() => { dismiss(); toggle.current?.focus(); }}>Close storage disclosure</button>
      </div>
      <p role="status" className="notice">{storage}</p>
    </div>
  </section>;
}
