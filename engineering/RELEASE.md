# First public release checklist

Release authority stays with the project owner. The task record contains the local evidence. [TASK-015](tasks/TASK-015.md)

## Candidate checks

- [x] Record independent review and resolve blockers (PASS, 2026-12-07; no blockers).
- [x] Optional: rerun the local production browser journeys via Playwright MCP (exploratory run recorded in TASK-015).
- [ ] Before committing, delete or ignore the generated `.playwright-mcp/` review output.
- [ ] Review a successful GitHub Actions run for the candidate revision.
- [ ] Check stable Chrome, Safari, Firefox, and Edge on supported devices. Exercise keyboard navigation and assistive technology, and complete the accessibility audit.
- [ ] Verify native installation and cold offline launch after restarting the device. Check storage protection grants and denials, eviction recovery, and the update fallback without Web Locks.
- [ ] Verify real-device receipt capture, constrained storage behavior on target devices, and peak memory during large ZIP operations.
- [ ] Import fictional single and bulk ICS files into Apple Calendar and Google Calendar. Check all-day dates, alarms, escaping, and repeated imports per CAL-05.

## Hosting and release approval

- [ ] Confirm Netlify hosting budget and choose the stable HTTPS origin. Changing origins creates a separate browser library.
- [ ] Obtain human approval before committing, pushing, deploying to any origin, publishing, tagging, or creating a GitHub release.
- [ ] Once approved, deploy a candidate to a separate preview origin with fictional records. Confirm the build uses `npm run build` and publishes `dist`. Disable analytics, injected scripts and other hosting post-processing that changes app assets.
- [ ] Check live HTTPS responses for CSP including `frame-ancestors 'none'`, no-sniff, frame denial, referrer and permissions policies. Confirm browser workflows have no CSP violations.
- [ ] Check HTTP cache headers on `/`, `/index.html`, `/sw.js`, `/update-coordination.js`, the manifest, and a hashed JS/CSS asset. Shell and worker entry points revalidate. Hashed Vite assets use one-year immutable caching. Inspect Cache Storage and test an offline reload and a two-tab update with existing fictional data.
- [ ] Record the approved revision and verify the production origin after authorized activation. Before a rollback, check compatibility with any database schema already written by the candidate and prefer a compatible forward fix when needed.

Hosting applies the generated `dist/_headers`. Vite preview exercises the security headers and app runtime locally. Live Netlify cache behavior and GitHub Actions execution remain pending. [Netlify custom headers](https://docs.netlify.com/manage/routing/headers/) · [GitHub Node.js CI](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs)
