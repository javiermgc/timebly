# Contributing

Thanks for helping with Timebly. Setup, scripts and Git hooks are in the
[README](README.md#development); this is the short version of how a change gets in.

1. **Branch from `main`** and keep the change focused: one feature or fix per PR.
2. **Run the checks** before pushing. `npm run check` covers format, lint, types and unit tests with
   coverage; also run `npm run test:e2e` when you touch the UI or the sync flow. CI runs the same, plus the
   Docker build and the security scans.
3. **Add tests** for new behaviour and bug fixes. Coverage must stay at or above the thresholds in
   `vitest.config.ts`.
4. **Write the PR title as a [Conventional Commit](https://www.conventionalcommits.org/)**
   (`feat: …`, `fix(sync): …`, `docs: …`). PRs are squash-merged, so the title becomes the commit on `main`
   and release-please uses it for the changelog and the next version (see
   [docs/releasing.md](docs/releasing.md)). In the description, say what changes and how you tested it.
5. **UI text is in Spanish**; code, comments, commits and PRs are in English. The interactive mockup in
   [`design/timebox-mockups.html`](design/timebox-mockups.html) is the design reference.

Security issues: please don't open a public issue; follow [SECURITY.md](SECURITY.md).
