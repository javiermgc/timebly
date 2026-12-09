# Releasing

Versions are cut by [release-please](https://github.com/googleapis/release-please) from
[Conventional Commits](https://www.conventionalcommits.org/).

## How it works

1. PRs are squash-merged and the **PR title** becomes the commit on `main`. The `PR title` check makes
   sure it is a Conventional Commit (`feat: …`, `fix(sync): …`, `chore: …`).
2. Every push to `main` runs `.github/workflows/release.yml`, which opens or updates a **Release PR**
   (`chore(main): release X.Y.Z`). It bumps the version in `package.json` / `package-lock.json` and adds
   the new entries to `CHANGELOG.md`.
3. Merging the Release PR creates the `vX.Y.Z` tag and the GitHub Release with the same changelog.
   Normal merges never publish anything.

Version bumps follow the commit types since the last release: `fix:` and `perf:` → patch, `feat:` →
minor, `!` or a `BREAKING CHANGE:` footer → major. `build`, `chore`, `ci`, `docs`, `refactor`,
`style` and `test` commits don't trigger a release on their own and are left out of the changelog.

Configuration: `release-please-config.json` (changelog sections, `bootstrap-sha` = the last commit
before automated releases) and `.release-please-manifest.json` (the current version).

## One-time GitHub setup

### Release GitHub App

Release PRs opened with the default `GITHUB_TOKEN` don't trigger CI, so release-please uses a token
from a small GitHub App. Until it is configured the `Release PR` job is skipped.

1. GitHub → Settings → Developer settings → GitHub Apps → **New GitHub App**. Name it e.g.
   `timebly-release`, set the homepage to the repository URL and untick **Webhook → Active**.
2. Repository permissions: **Contents: Read and write**, **Pull requests: Read and write** (Metadata:
   Read is mandatory). Nothing else. Installable only on this account.
3. On the App page note the **Client ID**, then **Private keys → Generate a private key** (.pem).
4. **Install App** on `javiermgc/timebly` only.
5. Repository → Settings → Secrets and variables → Actions:
   - variable `RELEASE_APP_CLIENT_ID` = the Client ID;
   - secret `RELEASE_APP_PRIVATE_KEY` = the full contents of the .pem file (then delete the file).

### Repository settings

- **General → Pull Requests:** allow squash merging only, with _Default commit message: Pull request
  title_; enable _Automatically delete head branches_.
- **Rules → Rulesets:**
  - branch ruleset for `main`: require a pull request and the CI + `PR title` status checks, block
    force pushes and deletions; bypass: the repository owner and the release App;
  - tag ruleset for `v*`: restrict creations, updates and deletions; bypass: the release App.
