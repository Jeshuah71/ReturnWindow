# Offline application contract

The production build registers the generated Workbox worker at the application
base URL. Its precache contains the HTML shell, manifest, icons and bundled
application, CSS and archive worker assets. Navigation uses the precached HTML.
There is no runtime caching route. Purchases, settings and receipt Blobs remain
in IndexedDB. Switching workers has no database migration, deletion or reset.

The dashboard reports offline readiness after a worker controls the page. Storage
and privacy opens the first-launch disclosure again. A browser profile stores
its acknowledgement locally. Only the storage protection button calls
`navigator.storage.persist()`. Its result describes the browser's response.

An explicit Apply update click asks the waiting worker to coordinate. The
worker sends a reservation to each live in-scope window, including uncontrolled
ones, with a three-second acknowledgement deadline. A window accepts only when
no modal is open and no protected operation is running. Its React root stays
inert until release, controller change or lease expiry.

UI purchase writes, receipt changes and the complete backup operation take a
shared Web Lock. After acknowledgements, the candidate takes the same lock
exclusively without waiting, checks the live window list again and proceeds
only within the deadline. A busy, late, newly opened or nonresponding window
causes deferral. When Web Locks are unavailable, users can finish their work
and close all app windows to let the browser activate the waiting version
through the native lifecycle.

A reserved window reloads only when the expected worker claims it within the
reservation and local work is idle. Other controller changes offer a reload
that the user can take after finishing work. A reservation expires six seconds
after the request started, so a lost message does not leave a tab inert.

The build embeds CSP in the HTML and emits `dist/_headers` for static hosts
that apply that file. The preview server applies the HTTP policy too.
Deployments need the HTTP CSP for `frame-ancestors`, as browsers ignore that
directive in HTML meta policies.
