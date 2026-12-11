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

## Docker images

The same workflow publishes `ghcr.io/javiermgc/timebly` for `linux/amd64` and `linux/arm64`:

| When                                | Built from            | Tags                          |
| ----------------------------------- | --------------------- | ----------------------------- |
| The Release PR is opened or updated | the Release PR branch | `edge`                        |
| The Release PR is merged            | the new `vX.Y.Z` tag  | `X.Y.Z`, `X.Y`, `X`, `latest` |

So `edge` is exactly what the next release will contain, and you can try it before merging the
Release PR (`docker pull ghcr.io/javiermgc/timebly:edge`). Each architecture is built on a native
GitHub runner (no emulation), smoke-tested with `scripts/docker-smoke.sh` and scanned with Trivy
before it is pushed by digest; a final job combines both digests into one multi-arch index and tags it.

Version bumps follow the commit types since the last release: `fix:` and `perf:` → patch, `feat:` →
minor, `!` or a `BREAKING CHANGE:` footer → major. `build`, `chore`, `ci`, `docs`, `refactor`,
`style` and `test` commits don't trigger a release on their own and are left out of the changelog.

Configuration: `release-please-config.json` (changelog sections, `bootstrap-sha` = the last commit
before automated releases) and `.release-please-manifest.json` (the current version).

## Supply chain

- **Immutable versions.** Before building and again before tagging, the workflow checks that
  `X.Y.Z` is not on GHCR yet (`scripts/check-image-tag-free.sh`) and fails instead of overwriting it.
  `X.Y`, `X`, `latest` and `edge` move on purpose.
- **Provenance and SBOM.** Each architecture is pushed with BuildKit provenance (`mode=max`) and an
  SPDX SBOM attached to the image. To read them:

  ```bash
  docker buildx imagetools inspect ghcr.io/javiermgc/timebly:X.Y.Z --format '{{json .SBOM}}'
  ```

- **Attestation.** The multi-arch index gets a signed GitHub build provenance attestation, also pushed
  to GHCR. Verify a version before deploying it:

  ```bash
  gh attestation verify oci://ghcr.io/javiermgc/timebly:X.Y.Z --owner javiermgc
  ```

- **Release assets.** Every GitHub Release gets the SBOM of each architecture
  (`timebly-X.Y.Z-linux-amd64.spdx.json`, `timebly-X.Y.Z-linux-arm64.spdx.json`).
