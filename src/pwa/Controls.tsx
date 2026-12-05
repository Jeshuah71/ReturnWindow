import { useState } from 'react';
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
  const [disclosure, setDisclosure] = useState(firstLaunch);
  const [storage, setStorage] = useState('');
  const [attempt, setAttempt] = useState<'pending' | 'deferred'>();

  function dismiss() {
    try {
      localStorage.setItem(disclosureKey, 'seen');
    } catch {
      // The disclosure remains available when browser settings block localStorage.
    }
    setDisclosure(false);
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
    <section aria-label="Application status">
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
    <section aria-label="Storage settings">
      <button className="text-button" aria-expanded={disclosure} aria-controls="storage-disclosure"
        onClick={() => disclosure ? dismiss() : setDisclosure(true)}>Storage and privacy</button>
      <div id="storage-disclosure" hidden={!disclosure}>
        <p>Purchases and receipts stay in this browser on this device. ReturnWindow uploads nothing.
          Other browsers and profiles have separate libraries. The app has no encryption or lock and relies on browser and device security.</p>
        <p>Use Export backup to save a copy. To delete everything, clear this site’s data in your browser settings.
          Clearing browser or device data, or browser eviction when space is low, can erase your library.</p>
        <div className="row-actions">
          <button className="secondary" onClick={() => void requestPersistence()}>Request storage protection</button>
          <button className="secondary" onClick={dismiss}>Close storage disclosure</button>
        </div>
        <p role="status">{storage}</p>
      </div>
    </section>
  </>;
}
