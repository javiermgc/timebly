# Timebly

[![Release](https://img.shields.io/github/v/release/javiermgc/timebly?sort=semver)](https://github.com/javiermgc/timebly/releases)
[![CI](https://github.com/javiermgc/timebly/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/javiermgc/timebly/actions/workflows/ci.yml)
[![CodeQL](https://github.com/javiermgc/timebly/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/javiermgc/timebly/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/javiermgc/timebly/badge)](https://scorecard.dev/viewer/?uri=github.com/javiermgc/timebly)
[![Coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjaviermgc%2Ftimebly%2Fbadges%2Fcoverage.json)](https://github.com/javiermgc/timebly/actions/workflows/ci.yml)
[![Node](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjaviermgc%2Ftimebly%2Fmain%2Fpackage.json&query=%24.engines.node&label=node&logo=nodedotjs&logoColor=white&color=339933)](package.json)

A single-user timeboxing planner for phone and desktop, after the paper "Timebox Planner": each day has a
**brain dump**, up to **three priorities (Top 3)** and a **timeline of boxes** where tasks get a start time and a
duration. At the end of the day a **review** moves what is left to the next day's brain dump — only when you
say so; nothing moves by itself.

- Installable **PWA**, fully usable **offline**.
- Phone and desktop stay **in sync** (live, via server-sent events); conflicting edits are resolved
  automatically, with a short notice when something had to give way.
- UI in Spanish. The design source of truth is the interactive mockup in [`design/timebox-mockups.html`](design/timebox-mockups.html).
- No accounts: Timebly is meant to run **behind a reverse proxy that handles access** (see
  [docs/deployment.md](docs/deployment.md)).

## Quick start (Docker)

```sh
docker compose up -d
# → http://127.0.0.1:9889  (image ghcr.io/javiermgc/timebly:1, data in the `timebly-data` volume)
```

Put it behind your reverse proxy with HTTPS before using it from a phone: the PWA install and the service
worker need HTTPS, and Timebly itself has no login. Details, proxy examples, backups and upgrades are in
[docs/deployment.md](docs/deployment.md).

## Development

Requires Node.js 22 (the server runs its TypeScript directly with Node's type stripping).

```sh
npm ci
npm run dev        # API on :9889 (watch mode) + Vite on :5173 with /api proxied
```

| Script                               | What it does                                                               |
| ------------------------------------ | -------------------------------------------------------------------------- |
| `npm run dev`                        | API server and Vite dev server together                                    |
| `npm run build`                      | Client bundle and service worker into `dist/client`                        |
| `npm start`                          | Production server (serves `dist/client` and the API)                       |
| `npm test`                           | Unit, component and API tests (Vitest)                                     |
| `npm run test:coverage`              | Same, with coverage and its thresholds (report in `coverage/index.html`)   |
| `npm run check`                      | Format check, lint, types and coverage: what CI runs, minus e2e and Docker |
| `npm run test:e2e`                   | Playwright end-to-end tests against a production build (desktop + Pixel 7) |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint                                                      |
| `npm run format` / `npm run knip`    | Prettier (write) and unused files, exports and dependencies                |
| `scripts/docker-smoke.sh`            | Builds the image and checks health, persistence and the non-root user      |
| `node scripts/generate-icons.mjs`    | Re-renders the PWA icons from `public/favicon.svg`                         |

### Git hooks and checks

`npm ci` installs the Git hooks (Husky):

- **pre-commit:** ESLint and Prettier on the staged files, and [gitleaks](https://github.com/gitleaks/gitleaks)
  on the staged changes. Install gitleaks once (`brew install gitleaks`, `scoop install gitleaks` or
  `winget install gitleaks`); without it the hook only warns, and CI scans anyway.
- **commit-msg:** [Conventional Commits](https://www.conventionalcommits.org/) via commitlint.
- **pre-push:** typecheck and unit tests with coverage. Skip once with `git push --no-verify`.

CI also runs the e2e tests, builds and scans the Docker image (Trivy), and scans for secrets (gitleaks),
vulnerable dependencies (npm audit, dependency review, OSV-Scanner) and code issues (CodeQL). Coverage must stay
at or above the thresholds in `vitest.config.ts`. See [SECURITY.md](SECURITY.md) to report a vulnerability.

PR titles must be Conventional Commits too: PRs are squash-merged and release-please turns those commits into
the changelog and the next version (see [docs/releasing.md](docs/releasing.md)).

See [CONTRIBUTING.md](CONTRIBUTING.md) for how a change gets in.

To hide bulk formatting commits from `git blame`: `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

## How it works

```
Browser / PWA: React UI ── reads ── Dexie (IndexedDB replica)
               user actions → ops → applied locally + outbox → SyncEngine ⇄ /api/sync/{push,pull,events}
Server:        Fastify ── better-sqlite3 (/data/timebly.db)
```

- Every change is an operation carrying only the changed fields and a hybrid logical clock per field. It is
  applied to the local replica at once and queued, so the app never waits for the network.
- Merging is last-writer-wins **per field**: editing different fields of a task on two devices keeps both.
- After merging, the server checks each touched day with the same rules the client uses (no overlapping boxes,
  boxes inside the day range, at most three priorities, deletes win over edits). Whatever was already there
  stands and the late change yields; the device that sent it shows a notice (with "Recuperar" for deletes).

## Project layout

```
src/shared/   domain rules, time math, HLC, merge and conflict resolution, zod schemas (client + server)
src/server/   Fastify app, SQLite store and migrations, sync API, SSE hub, CSV export
src/client/   React app: lib/ (replica, sync engine, actions, stores), components/, timeline/, views/
tests/        API tests (Vitest) and end-to-end tests (Playwright), including two-device sync
design/       interactive mockup (UI source of truth)
```
