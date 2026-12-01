# Changelog

This file records changes to the **package** (the StartOS wrapper). The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

- **Package versions** use Start9's ExVer form, `<upstream version>:<package revision>`.
- **Headscale's own changes** are in its [CHANGELOG](https://github.com/juanfont/headscale/blob/main/CHANGELOG.md).
- **Release notes** shown in StartOS live in `startos/versions/`.

## [Unreleased]

### Added

- Package scaffold from the StartOS SDK template.
- Reconnaissance, design, and architecture decision records (`docs/`).
- Repository tooling: lint, unit tests, gitleaks pre-commit and CI, Dependabot, upstream release watch.
- Headscale 0.29.8 service:
  - images pinned by digest;
  - StartOS-certificate and wildcard (DNS-01) modes;
  - user, device, route, policy, DNS, expiry, certificate and admin UI actions;
  - optional Headplane admin UI behind a StartOS password gate;
  - hardened defaults S1-S15 (see SECURITY.md).
