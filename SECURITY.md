# Security Policy

## Reporting a vulnerability

- **In this package** (the StartOS wrapper: actions, config generation, defaults, CI): use GitHub's **private vulnerability reporting** ("Report a vulnerability" under the Security tab). Please don't open a public issue.
- **In Headscale itself:** follow [Headscale's policy](https://github.com/juanfont/headscale/security).
- **In Headplane:** follow [Headplane's policy](https://github.com/tale/headplane/security).
- **In lego:** follow [lego's policy](https://github.com/go-acme/lego/security).

You can expect an acknowledgement within 7 days.

## Security defaults

This package deliberately departs from upstream defaults where they are weaker. Design decisions are recorded in `docs/adr/`.

| # | Upstream default | This package |
|---|---|---|
| S1 | No policy means **allow-all** between all nodes | Seeds a same-user-only policy; policy edits are validated before they apply |
| S2 | gRPC listens on all interfaces | gRPC on loopback only, and only when Headscale serves TLS itself |
| S3 | Metrics/debug listener (debug pages admit RFC1918 clients) | Disabled |
| S4 | Checks GitHub for updates | Disabled; updates arrive through StartOS |
| S5 | Any `server_url`, including `http://` | Public `https://` domain on 443 only, validated before start |
| S6 | CLI defaults; guides often use reusable, long-lived keys | Auth keys are single-use and valid 1 hour by default, shown once (masked), never stored by the package |
| S7 | Image referenced by tag | Every image pinned by digest; Docker Hub and GHCR cross-checked |
| S8 | Image runs as root | Non-root where StartOS allows it |
| S9 | Embedded DERP (opens public UDP/3478) | Off |
| S10 | Version skips are possible in naive wrappers | One minor at a time; Headscale refuses to start on a database from a skipped minor, and the logs say why |
| S11 | — | LICENSE and manifest both BSD-3-Clause |
| S12 | — | gitleaks in pre-commit and CI; Dependabot; third-party Actions pinned by SHA |
| S13 | All client DNS forced to Cloudflare | Clients keep their own resolvers unless you choose otherwise |
| S14 | Node keys never expire | Kept (avoids silently locking out headless servers); adjustable by action |
| S15 | Per-host certificate publishes the hostname in CT logs | Optional wildcard certificate via DNS-01, with guidance for a narrowly scoped credential and CAA `accounturi` pinning |

## Sensitive material on the server

| Item | Where | Notes |
|---|---|---|
| Noise private key | `/data/headscale/noise_private.key` | The server identity. Losing it forces every device to log in again |
| Pre-auth keys | Database, bcrypt-hashed by Headscale | Plain text is shown once by the action |
| API keys (admin UI) | Database, hashed by Headscale | Admin-equivalent. Short expiry; "Expire admin UI keys" revokes them all |
| Admin UI gate password | `/data/store.json` | StartOS needs it in clear to enforce the gate. No unprivileged container mounts `store.json`; only the root-run, short-lived action containers see the whole volume. Rotatable by action |
| Headplane session secret | `/data/headplane/cookie_secret` (`0600`) | Visible only to the Headplane container |
| DNS-provider credentials (wildcard mode) | `/data/acme/provider.env` (`0600`) | Never shown back, logged or passed on a command line. Scope them as narrowly as your provider allows |

All of the above is included in StartOS backups, which are encrypted.

## Residual risks

- **Gate password over HTTP:** on a plain-HTTP address of the admin UI (LAN `http://`, Tor `.onion`), the StartOS gate password is sent without TLS. Use the HTTPS addresses.

- **API exposure:** the `/api/v1` REST API is reachable on the public control address, as upstream; it requires an API key.
- **Hostname visibility:** the wildcard certificate keeps the hostname out of CT logs only. It is still visible through DNS, TLS SNI and passive-DNS datasets.
- **CI trust:** CI uses Start9's reusable workflows at `@master` (ADR 0010).
- **Supply chain:** no upstream image is signed. Digest pinning and the cross-registry check are the available controls.
