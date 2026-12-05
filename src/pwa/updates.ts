const lockName = 'returnwindow-update';
let operations = 0;
let reserved: { worker: ServiceWorker; token: string; expires: number; timer: number } | undefined;

export function canReload() {
  return operations === 0 && !document.querySelector('dialog[open]');
}

export async function protectOperation<T>(work: () => Promise<T>): Promise<T> {
  const unavailable = () => new Error('An application update is starting. Wait for it to finish and try again.');
  if (reserved) throw unavailable();
  operations += 1;
  try {
    if (!import.meta.env.PROD || !navigator.locks) return await work();
    return await navigator.locks.request(lockName, { mode: 'shared', ifAvailable: true }, lock => {
      if (!lock) throw unavailable();
      return work();
    });
  } finally {
    operations -= 1;
  }
}

export type UpdateState = 'ready' | 'waiting' | 'reload' | 'error';

export async function registerOffline(root: HTMLElement, notify: (state: UpdateState) => void) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;
  let controller = workers.controller;

  function release(token: string) {
    if (reserved?.token !== token) return;
    clearTimeout(reserved.timer);
    reserved = undefined;
    root.inert = false;
  }

  workers.addEventListener('message', event => {
    const { type, token, deadline } = event.data ?? {};
    if (type === 'returnwindow:release') {
      if (reserved?.worker === event.source) release(token);
      return;
    }
    if (type !== 'returnwindow:reserve' || !event.ports[0] || !(event.source instanceof ServiceWorker)) return;
    const ready = navigator.locks && !reserved && canReload() && Date.now() < deadline;
    if (ready) {
      const expires = deadline + 3000;
      root.inert = true;
      reserved = { worker: event.source, token, expires, timer: window.setTimeout(() => release(token), expires - Date.now()) };
    }
    event.ports[0].postMessage(Boolean(ready));
  });

  workers.addEventListener('controllerchange', () => {
    const previous = controller;
    controller = workers.controller;
    if (!previous && !reserved) {
      notify('ready');
      return;
    }
    if (reserved) {
      const { worker, token, expires } = reserved;
      const approved = controller === worker && Date.now() < expires && canReload();
      release(token);
      if (approved) {
        window.location.reload();
        return;
      }
    }
    notify('reload');
  });

  try {
    const registration = await workers.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
    function waiting() {
      if (registration.waiting) notify('waiting');
    }
    function observe(worker: ServiceWorker | null) {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && !workers.controller) notify('error');
        else waiting();
      });
    }
    registration.addEventListener('updatefound', () => observe(registration.installing));
    observe(registration.installing);
    if (controller) notify('ready');
    waiting();
    function check() {
      if (document.visibilityState === 'visible') void registration.update().catch(() => {});
    }
    document.addEventListener('visibilitychange', check);
    window.setInterval(check, 60_000);
  } catch {
    notify('error');
  }
}

export async function activateUpdate(): Promise<boolean> {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.waiting || !canReload()) return false;
  const worker = registration.waiting;
  return new Promise(resolve => {
    const channel = new MessageChannel();
    function finish(activated: boolean) {
      clearTimeout(timer);
      channel.port1.close();
      resolve(activated);
    }
    const timer = window.setTimeout(() => finish(false), 4000);
    channel.port1.onmessage = event => finish(event.data === true);
    worker.postMessage({ type: 'returnwindow:activate' }, [channel.port2]);
  });
}
