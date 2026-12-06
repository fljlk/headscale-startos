# 0009 — No operator-specific data in the repository

- Status: Accepted
- Origin: **Own choice**
- Date: 2026-12-01

## Context

The repository is public and proposed to Start9-Community. If it names a maintainer's own domain, labels, IP addresses or DNS host, it publicly ties that domain to a Headscale server. That would undo the confidentiality goal behind [ADR 0002](0002-optional-wildcard-dns01.md).

## Decision

- **Placeholders only:** tracked files use `example.com`, `<operator-domain>` and `<label>`.
- **Private notes stay local:** operator-specific notes live in `docs/private/`, which is gitignored.
- **Gitleaks, two layers:**
  - CI scans the full history with the tracked `.gitleaks.toml`, which uses only gitleaks' default rules.
  - The operator-domain rule exists **locally only**. It lives in `.gitleaks.local.toml` (gitignored, extends `.gitleaks.toml`), because the pattern itself would name the domain. The pre-commit hook (`scripts/gitleaks-staged.sh`) uses that file when present.
- **Test and run artifacts stay out of git:** scratch data is gitignored (`test/docker/.work/`, `.test-tmp/`).

## Consequences

- CI cannot catch operator data. Only commits made on a machine that has `.gitleaks.local.toml` are checked against the domain rule, so each maintainer creates their own copy.
- Test results are described in commit messages without hostnames, IPs or node names.
