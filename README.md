# ReturnWindow

ReturnWindow is a local-first web app for tracking purchases, receipts, return windows, and warranties. It runs in your browser and can reopen offline after the app finishes caching.

ReturnWindow is a non-commercial portfolio application and engineering case study. [Open the live demo](https://returnwindow.netlify.app/)

## Screenshots

Desktop dashboard and mobile layout with fictional purchases.

![Desktop overview with return deadlines and purchase list](docs/screenshots/desktop.png)

<img src="docs/screenshots/mobile.png" width="390" alt="Mobile dashboard with stacked deadlines, purchases, and storage controls">

## Features

- Add, search, filter, edit, and delete purchases. See upcoming and expired return windows and expiring warranties.
- Attach and download receipts. Preview supported images in the app. PDFs are download-only.
- Download individual or bulk iCalendar reminders.
- Export purchases and receipts as a ZIP. Preview a restore, then merge or replace the library.
- Use the cached app offline and apply available updates from the dashboard.

## Run locally

Use Git and Node.js 26.14.0, the version configured for CI and hosting. From a local checkout:

```sh
npm ci
npm run dev
```

To build and preview production at `http://127.0.0.1:4173`:

```sh
npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

To validate:

```sh
npx playwright install chromium
npm run typecheck
npm test
node scripts/validation/validate-harness.mjs
node --test scripts/{metrics,validation,hooks}/*.test.mjs
```

The GitHub Actions workflow runs these checks on Linux and installs Chromium system dependencies.

## Architecture

```mermaid
flowchart LR
    Host["Static Vite build"] --> UI["React and TypeScript UI"]
    Host --> SW["Workbox service worker"]
    SW --> Cache["Offline app shell cache"]
    Cache --> UI
    UI <--> DB["Dexie / IndexedDB"]
    UI <--> Archive["ZIP worker / zip.js"]
    Archive <--> ZIP["User-selected backup file"]
    UI --> ICS["iCalendar download"]
```

Zod validates structured inputs. Vitest covers domain rules and codecs. Playwright covers browser journeys and production service-worker behavior.

## Privacy and limitations

Purchases and receipts stay in IndexedDB for the current browser profile and origin. The app requires no account and has no backend or telemetry. The service worker caches app files. Browser eviction, clearing site data, or losing a device can erase the library. Storage protection depends on the browser. Export backups regularly and keep them private. The library and ZIP exports rely on device and browser security and have no app-level encryption or lock. Calendar downloads can contain purchase details.

See the release checklist for browser, assistive technology, native install, storage, calendar-import, and hosting checks that remain open. [Release checklist](engineering/RELEASE.md)

## Engineering workflow

Claude Code imports the shared [AGENTS.md](AGENTS.md) through [CLAUDE.md](CLAUDE.md). Codex uses the same instructions. Both use the shared [execute-task skill](.agents/skills/execute-task/SKILL.md), exposed to Claude Code by the `.claude/skills/execute-task` symlink. Each assigned task defines its approved scope and validation. A separate reviewer checks the implementation and records the result in the task. [Engineering Constitution](engineering/CONSTITUTION.md)

Advisory Stop hooks in `.claude/settings.json` and `.codex/hooks.json` and the optional Git pre-commit hook share a validator. Local Git hook activation uses `git config core.hooksPath scripts/hooks`. Review the hook trust settings before enabling them. [Hook design and limitations](engineering/decisions/ADR-001.md)

The recorded baseline contains repository counts, validation timings, and context byte sizes. No tool-reported token benchmark is recorded, so token usage and savings cannot be quantified. The collector supports Claude result JSON and Codex exec or rollout JSONL. Keep raw captures outside the repository. [Metrics guide](engineering/metrics/README.md) · [Baseline](engineering/metrics/BASELINE.md)
