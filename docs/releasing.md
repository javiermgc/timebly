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
