import { liveQuery } from 'dexie';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { serializeCalendar } from '../../calendar/ics';
import { formatDate, localToday } from '../../domain/dates';
import {
  emptyFilters, filterPurchases, formatPrice, purchaseStates, purchaseView, returnStates, sortOptions, warrantyStates,
  type Filters, type Purchase, type PurchaseFields, type PurchaseView, type Sort,
} from '../../domain/purchases';
import { PurchaseConflict, type PurchaseDatabase, type PurchaseSnapshot } from '../../storage/purchases';
import { downloadBlob } from '../../receipts/files';
import { PwaControls, StorageSettings } from '../../pwa/Controls';
import { protectOperation, type UpdateState } from '../../pwa/updates';
import { Backup } from '../backup/Backup';
import { ReceiptsDialog } from '../receipts/Receipts';
import { Modal, PurchaseForm } from './PurchaseForm';

type Editor = { mode: 'add' } | { mode: 'edit' | 'delete' | 'receipts'; purchase: Purchase; token?: string };

function useToday() {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    let midnight: number;
    function refresh() {
      setToday(localToday());
      window.clearTimeout(midnight);
      const tomorrow = new Date();
      tomorrow.setHours(24, 0, 0, 0);
      midnight = window.setTimeout(refresh, Math.max(1, tomorrow.getTime() - Date.now()));
    }
    refresh();
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(midnight);
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}

function Status({ children }: { children: ReactNode }) {
  const tone = children === 'Expired' ? 'red' : ['Due soon', 'Last day', 'Expiring soon'].includes(String(children))
    ? 'amber' : ['Active', 'Open', 'Kept'].includes(String(children)) ? 'green' : 'neutral';
  return <span className={`status ${tone}`}>{children}</span>;
}

function displayState(state: string) {
  return state[0].toUpperCase() + state.slice(1);
}

function ReminderGroup({ title, empty, rows, kind, edit }: {
  title: string; empty: string; rows: PurchaseView[]; kind: 'upcoming' | 'warranty' | 'expired'; edit: (purchase: Purchase, trigger: HTMLButtonElement) => void;
}) {
  const date = (row: PurchaseView) => (kind === 'warranty' ? row.warrantyEnd : row.deadline) ?? '';
  const ordered = rows.sort((a, b) => date(a).localeCompare(date(b)) || a.purchase.id.localeCompare(b.purchase.id));
  return <section className={`reminder ${kind}-reminder`} aria-label={title}>
    <h3>{title} <span className="count">{rows.length}</span></h3>
    {rows.length === 0 ? <p>{empty}</p> : <ul>
      {ordered.map(row => <li key={row.purchase.id}>
        <button className="text-button" onClick={event => edit(row.purchase, event.currentTarget)}>{row.purchase.name}</button>
        <div className="reminder-date">
          <time dateTime={date(row)}>{formatDate(date(row))}</time>
          <Status>{kind === 'warranty' ? row.warrantyStatus : row.returnStatus}</Status>
        </div>
      </li>)}
    </ul>}
  </section>;
}

export function Dashboard({ database, update }: { database: PurchaseDatabase; update?: UpdateState }) {
  const today = useToday();
  const [snapshot, setSnapshot] = useState<PurchaseSnapshot>();
  const [loadError, setLoadError] = useState('');
  const [needsReload, setNeedsReload] = useState(false);
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [sort, setSort] = useState<Sort>('Purchase date');
  const [ascending, setAscending] = useState(false);
  const [editor, setEditor] = useState<Editor>();
  const [calendarExport, setCalendarExport] = useState<{ purchaseId?: string; purchaseName?: string }>();
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');
  const addButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [overviewNotices, setOverviewNotices] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    const subscription = liveQuery(() => database.snapshot()).subscribe({
      next: value => {
        setSnapshot(value);
        setLoadError('');
      },
      error: () => setLoadError('Could not open your purchase library. Check that browser storage is available, then retry.'),
    });
    function versionChange() {
      setNeedsReload(true);
      setLoadError('The purchase library changed versions in another tab. Reload this page to continue.');
    }
    function blocked() {
      setLoadError('Another tab is blocking an update to your purchase library. Close other ReturnWindow tabs and retry.');
    }
    database.on('versionchange', versionChange);
    database.on('blocked', blocked);
    return () => {
      database.on('versionchange').unsubscribe(versionChange);
      database.on('blocked').unsubscribe(blocked);
      subscription.unsubscribe();
    };
  }, [database, reload]);

  function openEditor(mode: 'edit' | 'delete' | 'receipts', purchase: Purchase, trigger: HTMLButtonElement) {
    opener.current = trigger;
    setNotice('');
    setDeleteError('');
    setEditor({ mode, purchase, token: snapshot?.mutationToken });
  }

  function addPurchase(trigger: HTMLButtonElement) {
    opener.current = trigger;
    setNotice('');
    setEditor({ mode: 'add' });
  }

  function closeEditor(restoreOpener = true) {
    const trigger = opener.current;
    setEditor(undefined);
    setCalendarExport(undefined);
    requestAnimationFrame(() => {
      if (restoreOpener && trigger?.isConnected) trigger.focus();
      else addButton.current?.focus();
    });
  }

  function openCalendarExport(trigger: HTMLButtonElement, purchase?: Purchase) {
    opener.current = trigger;
    setNotice('');
    setCalendarExport({ purchaseId: purchase?.id, purchaseName: purchase?.name });
  }

  function exportCalendar() {
    if (!calendarExport || !snapshot || loadError) return;
    const { purchaseId } = calendarExport;
    const purchases = purchaseId ? snapshot.purchases.filter(purchase => purchase.id === purchaseId) : snapshot.purchases;
    const now = new Date();
    const content = serializeCalendar(purchases, localToday(now), now);
    if (content) {
      downloadBlob(new Blob([content], { type: 'text/calendar;charset=utf-8' }), 'returnwindow-reminders.ics');
    } else {
      setNotice('There are no eligible deadlines to export.');
    }
    closeEditor();
  }

  async function save(fields: PurchaseFields) {
    if (!editor) return;
    try {
      await protectOperation(async () => {
        if (editor.mode === 'add') await database.add(fields, localToday());
        else await database.update(editor.purchase.id, fields, editor.token);
      });
      closeEditor(editor.mode !== 'add' || opener.current === addButton.current);
      setNotice(editor.mode === 'add' ? 'Purchase added.' : 'Purchase updated.');
    } catch (error) {
      if (error instanceof PurchaseConflict) throw error;
      throw new Error('Could not save the purchase. Check available browser storage and try again.');
    }
  }

  async function remove() {
    if (editor?.mode !== 'delete' || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await protectOperation(() => database.remove(editor.purchase.id, editor.token));
      closeEditor(false);
      setNotice('Purchase deleted.');
    } catch (error) {
      setDeleteError(error instanceof PurchaseConflict ? error.message : 'Could not delete the purchase. Try again.');
    } finally {
      setDeleteBusy(false);
    }
  }

  const rows = (snapshot?.purchases ?? []).map(purchase => purchaseView(purchase, today));
  const upcoming = rows.filter(row => row.returnStatus && row.returnDays !== undefined && row.returnDays >= 0);
  const dueSoon = upcoming.filter(row => row.returnStatus === 'Due soon' || row.returnStatus === 'Last day');
  const expiring = rows.filter(row => row.warrantyStatus === 'Expiring soon');
  const expired = rows.filter(row => row.returnStatus === 'Expired');
  const retailers = [...new Set(rows.flatMap(({ purchase }) => purchase.retailer ? [purchase.retailer] : []))].sort();
  const currencies = [...new Set(rows.flatMap(({ purchase }) => purchase.price ? [purchase.price.currency] : []))].sort();
  const effectiveSort = sort === 'Price' && !filters.currency ? 'Purchase date' : sort;
  const visible = filterPurchases(rows, filters, sort, ascending);

  function select(key: Exclude<keyof Filters, 'query'>, label: string, options: readonly string[]) {
    const values = [...new Set([...options, ...(filters[key] ? [filters[key]] : [])])];
    return <div className="field"><label htmlFor={`filter-${key}`}>{label}</label>
      <select id={`filter-${key}`} value={filters[key]} onChange={event => setFilters({ ...filters, [key]: event.target.value })}>
        <option value="">All</option>
        {values.map(value => <option key={value} value={value}>{key === 'purchase' ? displayState(value) : value}</option>)}
      </select>
    </div>;
  }

  const edit = (purchase: Purchase, trigger: HTMLButtonElement) => openEditor('edit', purchase, trigger);

  return <>
    <a className="skip" href="#main">Skip to dashboard</a>
    <header className="site-header">
      <div className="shell header-inner">
        <span className="brand"><span className="brand-mark" aria-hidden="true">↶</span>ReturnWindow</span>
        <nav aria-label="Main navigation">
          <a href="#overview">Overview</a>
          <a href="#purchases">Purchases</a>
          <a href="#data-storage">Data &amp; Storage</a>
        </nav>
        <span className="local-label">Stored on this device</span>
      </div>
    </header>
    <main id="main" className="shell" tabIndex={-1}>
      <section aria-labelledby="overview">
        <div className="page-title">
          <div><h1 id="overview" tabIndex={-1}>Overview</h1><p>Keep track of purchases, returns, and warranties.</p></div>
          <button ref={addButton} onClick={event => addPurchase(event.currentTarget)} disabled={!snapshot || Boolean(loadError)}>
            <span aria-hidden="true">＋ </span>Add purchase
          </button>
        </div>
        <PwaControls update={update} />
        <div role="status" className="notice">{notice}</div>
        <div ref={setOverviewNotices} className="overview-notices" />
        {loadError ? <section className="empty">
          <p className="error" role="alert">{loadError}</p>
          {needsReload ? <button className="secondary" onClick={() => window.location.reload()}>Reload page</button>
          : <button className="secondary" onClick={() => {
            database.close({ disableAutoOpen: false });
            setSnapshot(undefined);
            setLoadError('');
            setReload(value => value + 1);
          }}>Retry</button>}
        </section> : !snapshot ? <p role="status">Loading purchases…</p> : <>
          <dl className="overview-metrics">
            <div><dt>Total purchases</dt><dd>{rows.length.toLocaleString()}</dd></div>
            <div><dt>Returns due soon</dt><dd>{dueSoon.length.toLocaleString()}</dd></div>
            <div><dt>Warranties expiring soon</dt><dd>{expiring.length.toLocaleString()}</dd></div>
          </dl>
          <section aria-labelledby="deadlines">
            <div className="library-head section-head">
              <h2 id="deadlines">Deadlines</h2>
              <button className="secondary" onClick={event => openCalendarExport(event.currentTarget)}>Export all reminders</button>
            </div>
            <div className="reminder-grid">
              <ReminderGroup title="Upcoming returns" empty="No upcoming returns." kind="upcoming" edit={edit}
                rows={upcoming} />
              <ReminderGroup title="Expiring warranties" empty="No warranties expiring soon." kind="warranty" edit={edit}
                rows={expiring} />
              <ReminderGroup title="Expired returns" empty="No expired return windows." kind="expired" edit={edit}
                rows={expired} />
            </div>
          </section>
        </>}
      </section>
      <section className="library" aria-labelledby="purchases">
        <div className="library-head"><h2 id="purchases" tabIndex={-1}>Purchases</h2>
          {snapshot && !loadError && <span className="count">{rows.length.toLocaleString()}</span>}
        </div>
        {loadError ? <p className="hint unavailable">Your purchase library is unavailable.</p>
          : !snapshot ? <p className="hint unavailable">Loading purchase library…</p>
          : rows.length === 0 ? <div className="empty">
          <span className="empty-mark" aria-hidden="true">＋</span>
          <h3>No purchases yet</h3>
          <p>Add your first purchase to start tracking its return window and warranty.</p>
          <button onClick={event => addPurchase(event.currentTarget)}>Add your first purchase</button>
        </div> : <>
          <div className="filters">
            <label className="field search">Search purchases
              <input type="search" placeholder="Item, retailer, or notes" value={filters.query}
                onChange={event => setFilters({ ...filters, query: event.target.value })} />
            </label>
            {select('purchase', 'Purchase status', purchaseStates)}
            {select('returns', 'Return status', returnStates)}
            {select('warranty', 'Warranty status', warrantyStates)}
            {select('retailer', 'Retailer', retailers)}
            {select('currency', 'Currency', currencies)}
          </div>
          <div className="results">
            <span role="status">{visible.length} of {rows.length} shown</span>
            <label>Sort by <select value={effectiveSort} onChange={event => setSort(event.target.value as Sort)}>
              {sortOptions.map(option => <option key={option} disabled={option === 'Price' && !filters.currency}>{option}</option>)}
            </select></label>
            <button className="secondary" onClick={() => setAscending(value => !value)}>
              {ascending ? 'Ascending' : 'Descending'}
            </button>
            {Object.values(filters).some(Boolean) && <button className="text-button" onClick={() => setFilters(emptyFilters)}>Clear filters</button>}
          </div>
          {!filters.currency && <p className="hint sort-hint">Select a currency to sort by price.</p>}
          {visible.length === 0 ? <div className="empty"><h3>No matching purchases</h3><p>Change your search or clear the filters.</p></div> :
            <ul className="purchase-list">{visible.map(row => {
              const purchase = row.purchase;
              return <li className="purchase-row" key={purchase.id}>
                <div className="identity">
                  <h3>{purchase.name}</h3>
                  <p>{purchase.retailer && <>{purchase.retailer} · </>}{formatDate(purchase.purchaseDate)}</p>
                  {purchase.price && <p>{formatPrice(purchase.price)}</p>}
                  {purchase.notes && <p className="purchase-notes">{purchase.notes}</p>}
                </div>
                <div className="metric"><span>Purchase status</span><Status>{displayState(purchase.status)}</Status></div>
                <div className="metric"><span>Return deadline</span>
                  {row.deadline && <time dateTime={row.deadline}>{formatDate(row.deadline)}</time>}
                  {row.returnStatus && <Status>{row.returnStatus}</Status>}
                  {!row.deadline && !row.returnStatus && <span>—</span>}
                </div>
                <div className="metric"><span>Warranty end</span>
                  {row.warrantyEnd && <time dateTime={row.warrantyEnd}>{formatDate(row.warrantyEnd)}</time>}
                  {row.warrantyStatus && <Status>{row.warrantyStatus}</Status>}
                  {!row.warrantyEnd && !row.warrantyStatus && <span>—</span>}
                </div>
                <div className="row-actions">
                  <button className="text-button" aria-label={`Receipts for ${purchase.name}`}
                    onClick={event => openEditor('receipts', purchase, event.currentTarget)}>Receipts</button>
                  <button className="text-button" aria-label={`Export reminders for ${purchase.name}`}
                    onClick={event => openCalendarExport(event.currentTarget, purchase)}>Export reminders</button>
                  <button className="secondary" aria-label={`Edit ${purchase.name}`} onClick={event => edit(purchase, event.currentTarget)}>Edit</button>
                  <button className="text-button danger-text" aria-label={`Delete ${purchase.name}`}
                    onClick={event => openEditor('delete', purchase, event.currentTarget)}>Delete</button>
                </div>
              </li>;
            })}</ul>}
        </>}
      </section>
      <section className="data-section" aria-labelledby="data-storage">
        <h2 id="data-storage" tabIndex={-1}>Data &amp; Storage</h2>
        <div className="data-grid">
          {snapshot && !loadError && <Backup database={database} snapshot={snapshot} today={today} reminderTarget={overviewNotices} />}
          <StorageSettings noticeTarget={overviewNotices} />
        </div>
      </section>
    </main>
    {(editor?.mode === 'add' || editor?.mode === 'edit') && <PurchaseForm purchase={editor.mode === 'edit' ? editor.purchase : undefined}
      today={today} onSave={save} onDismiss={closeEditor} />}
    {editor?.mode === 'delete' && <Modal title="Delete purchase?" busy={deleteBusy} onDismiss={closeEditor}>
      <p><strong>{editor.purchase.name}</strong> and its receipts will be permanently removed.</p>
      <p role="alert" className="error">{deleteError}</p>
      <div className="actions">
        <button autoFocus className="secondary" disabled={deleteBusy} onClick={() => closeEditor()}>Cancel</button>
        <button className="danger" disabled={deleteBusy} onClick={remove}>{deleteBusy ? 'Deleting…' : 'Delete purchase'}</button>
      </div>
    </Modal>}
    {editor?.mode === 'receipts' && <ReceiptsDialog database={database} purchase={editor.purchase} onDismiss={closeEditor} />}
    {calendarExport && <Modal title="Export calendar reminders?" busy={false} onDismiss={closeEditor}>
      {calendarExport.purchaseName && <p>Export reminders for <strong>{calendarExport.purchaseName}</strong>.</p>}
      <p>The calendar file includes item and retailer names. Import it into the calendar of your choice.</p>
      <p>Your calendar controls imported events and notifications. ReturnWindow never updates or removes imported
        events when a purchase’s dates or status change or when a purchase is deleted. Re-importing the file
        may update or duplicate events, depending on your calendar.</p>
      <div className="actions">
        <button autoFocus className="secondary" onClick={() => closeEditor()}>Cancel</button>
        <button onClick={exportCalendar} disabled={Boolean(loadError)}>Download .ics</button>
      </div>
    </Modal>}
  </>;
}
