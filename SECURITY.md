# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub's private vulnerability reporting](https://github.com/javiermgc/timebly/security/advisories/new),
not in public issues. Include what you found, how to reproduce it and the version or commit you tested.

You should get an answer within a week. Fixes are released on `main` and in the Docker image built from it.

## Supported versions

Only the latest commit on `main` is supported.

## Scope

Timebly has no authentication by design: it must run behind a reverse proxy that controls access
(see [docs/deployment.md](docs/deployment.md)). Reports that only show that an unprotected instance is
reachable are out of scope; anything that bypasses the proxy, reads or corrupts data, or runs code is in scope.

## How the repository is protected

- Secrets: gitleaks in a pre-commit hook and in CI, plus GitHub secret scanning with push protection.
- Dependencies: Dependabot alerts and updates, dependency review on pull requests, `npm audit` and OSV-Scanner.
- Code: CodeQL (`security-extended`) on every pull request and weekly.
- Image: Trivy scans the Docker image and the Dockerfile on every pull request and weekly.
