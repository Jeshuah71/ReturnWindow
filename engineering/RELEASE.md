# Public portfolio release checklist

ReturnWindow is complete for non-commercial portfolio demonstration. The owner accepted Netlify's injected HUD as a hosting limitation after the deployed app passed the sampled Chromium workflows on 2026-12-07. Commercial production readiness and compliance are outside this closeout. [Live verification evidence](tasks/TASK-015.md#live-production-verification)

## Candidate checks

- [x] Record independent review and resolve blockers (PASS, 2026-12-07; no blockers).
- [x] Optional: rerun the local production browser journeys via Playwright MCP (exploratory run recorded in TASK-015).
- [x] Exclude generated `.playwright-mcp/` review output with `.gitignore`.
- [ ] Review a successful GitHub Actions run for the candidate revision.
- [ ] Check stable Chrome, Safari, Firefox, and Edge on supported devices. Exercise keyboard navigation and assistive technology, and complete the accessibility audit.
- [ ] Verify native installation and cold offline launch after restarting the device. Check storage protection grants and denials, eviction recovery, and the update fallback without Web Locks.
- [ ] Verify real-device receipt capture, constrained storage behavior on target devices, and peak memory during large ZIP operations.
- [ ] Import fictional single and bulk ICS files into Apple Calendar and Google Calendar. Check all-day dates, alarms, escaping, and repeated imports per CAL-05.

## Hosting and release approval

- [x] Use the existing Netlify HTTPS origin for the portfolio demonstration. [Live demo](https://returnwindow.netlify.app/)
- [ ] Obtain human approval before committing, pushing, deploying to any origin, publishing, tagging, or creating a GitHub release.
- [ ] Once approved, deploy a candidate to a separate preview origin with fictional records. Confirm the build uses `npm run build` and publishes `dist`. Disable analytics, injected scripts and other hosting post-processing that changes app assets.
- [x] Verify the live HTTP-to-HTTPS redirect and HTTPS security headers, including CSP `frame-ancestors 'none'`, nosniff, frame denial, referrer and permissions policies.
- [x] Record the owner-accepted Netlify HUD limitation. Chromium logged four startup CSP errors from the widget's iframe and its script failed offline. The strict CSP blocked the inline script and style attempts. Sampled workflows continued and no cross-origin requests or app data uploads were observed.
- [x] Verify live HTTP cache headers on `/`, `/index.html`, `/sw.js`, `/update-coordination.js`, the manifest and hashed JS/CSS. Shell and worker entry points advertised mandatory revalidation and hashed assets advertised one-year immutable caching. Inspected seven Cache Storage entries and verified offline reload and offline workflows with fictional data.
- [ ] Verify a hosted two-tab update with existing fictional data.
- [ ] Record the approved revision and verify the production origin after authorized activation. Before a rollback, check compatibility with any database schema already written by the candidate and prefer a compatible forward fix when needed.

Live header and cache checks used `https://returnwindow.netlify.app/`. GitHub Actions execution, Netlify build settings, preview-origin verification and deployed revision confirmation remain open. [Netlify custom headers](https://docs.netlify.com/manage/routing/headers/) · [GitHub Node.js CI](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs)
