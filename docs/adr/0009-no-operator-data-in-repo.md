# 0009 — No operator-specific data in the repository

- Status: Proposed
- Origin: **Own choice**
- Date: 2026-12-01

## Context

The repository will be made public and proposed to Start9-Community. If it names the developer's own domain, labels, IP addresses or DNS host, it publicly ties that domain to a Headscale server. That would undo the confidentiality goal behind ADR 0002.

## Decision

- **Placeholders only:** tracked files use `example.com`, `<operator-domain>` and `<label>`.
- **Private notes stay local:** operator-specific notes live in `docs/private/`, which is gitignored.
- **Gitleaks backstop:** a custom gitleaks rule fails the pre-commit hook and CI if the operator's domain appears in tracked files. The pattern itself lives in an untracked local config.
- **Before going public:** the test report (`docs/TEST-REPORT.md`) is redacted (hostnames, IPs, node names), and the docs are re-scanned.

## Consequences

The test report is less specific than it could be. That is acceptable.
