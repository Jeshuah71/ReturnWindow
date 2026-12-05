/* global self */
const lockName = 'returnwindow-update';
let coordinating = false;

async function appWindows() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return windows.filter(client => client.url.startsWith(self.registration.scope));
}

function reserve(client, token, deadline) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    function finish(ready) {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ready);
    }
    const timer = setTimeout(() => finish(false), Math.max(0, deadline - Date.now()));
    channel.port1.onmessage = event => finish(event.data === true);
    client.postMessage({ type: 'returnwindow:reserve', token, deadline }, [channel.port2]);
  });
}

self.addEventListener('message', event => {
  if (event.data?.type !== 'returnwindow:activate' || !event.ports[0]) return;
  const reply = event.ports[0];
  if (coordinating || !self.navigator.locks || !event.source) {
    reply.postMessage(false);
    return;
  }
  coordinating = true;
  event.waitUntil((async () => {
    let windows = [];
    let activated = false;
    const token = crypto.randomUUID();
    const deadline = Date.now() + 3000;
    try {
      windows = await appWindows();
      if (!windows.some(client => client.id === event.source.id)) return;
      const ready = await Promise.all(windows.map(client => reserve(client, token, deadline)));
      if (!ready.every(Boolean)) return;
      await self.navigator.locks.request(lockName, { ifAvailable: true }, async lock => {
        if (!lock) return;
        const current = await appWindows();
        if (Date.now() >= deadline || current.some(client => !windows.some(previous => previous.id === client.id))) return;
        await self.skipWaiting();
        activated = true;
      });
    } finally {
      if (!activated) {
        for (const client of windows) client.postMessage({ type: 'returnwindow:release', token });
      }
      coordinating = false;
      reply.postMessage(activated);
    }
  })());
});
