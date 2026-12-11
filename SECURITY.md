# Security Policy

## Reporting a vulnerability

- **In this package** (the StartOS wrapper: actions, config generation, defaults, CI): use GitHub's **private vulnerability reporting** ("Report a vulnerability" under the Security tab). Please don't open a public issue.
- **In Headscale:** [Headscale's policy](https://github.com/juanfont/headscale/security).
- **In Headplane:** [Headplane's policy](https://github.com/tale/headplane/security).
- **In lego:** [lego's policy](https://github.com/go-acme/lego/security).

You can expect an acknowledgement within 7 days.

## Security defaults

This package departs from upstream defaults where they are weaker. The reasons are in [`docs/adr/`](docs/adr/).

| # | Upstream default | This package |
|---|---|---|
| S1 | No policy means **allow-all** between all nodes | Seeds a same-user-only policy; policy edits are validated before they apply |
| S2 | gRPC listens on all interfaces | No gRPC: Headscale 0.30 removed it ([ADR 0013](docs/adr/0013-headscale-from-pinned-commit.md)) |
| S3 | Metrics/debug listener (debug pages admit RFC1918 clients) | Disabled |
| S4 | Checks GitHub for updates | Disabled; updates arrive through StartOS |
| S5 | Any `server_url`, including `http://` | Public `https://` domain on 443 only, validated before start |
| S6 | CLI defaults; guides often use reusable, long-lived keys | Auth keys are single-use and valid 1 hour by default |
| S7 | Image referenced by tag | Every image pinned by digest; Docker Hub and GHCR cross-checked |
| S8 | Image runs as root | Non-root where StartOS allows it |
| S9 | Embedded DERP (opens public UDP/3478) | Off |
| S10 | Version skips are possible in naive wrappers | One minor at a time ([ADR 0007](docs/adr/0007-upgrade-one-minor-at-a-time.md)) |
| S11 | — | LICENSE and manifest both BSD-3-Clause |
| S12 | — | gitleaks in pre-commit and CI; Dependabot; third-party Actions pinned by SHA |
| S13 | All client DNS forced to Cloudflare | Clients keep their own resolvers unless you choose otherwise |
| S14 | Node keys never expire | Kept (avoids silently locking out headless servers); adjustable by action |
| S15 | Per-host certificate publishes the hostname in CT logs | Optional wildcard certificate via DNS-01, with guidance for a narrowly scoped credential and CAA `accounturi` pinning ([guide](docs/wildcard-certificate.md)) |

## Sensitive material on the server

| Item | Where | Notes |
|---|---|---|
| Noise private key | `/data/headscale/noise_private.key` | The server identity. Losing it forces every device to log in again |
| Pre-auth keys | Database, bcrypt-hashed by Headscale | Plain text is shown once by the action, masked, and never logged or stored by the package |
| API keys (admin UI) | Database, hashed by Headscale | Admin-equivalent. 30-day expiry; **Expire All API Keys** revokes them all |
| Admin UI gate password | `store.json` on the `startos` volume | StartOS needs it in clear to enforce the gate. No container mounts that volume. Rotatable by action |
| Headplane session secret | `/data/headplane/cookie_secret` (`0600`) | Visible only to the Headplane container |
| DNS-provider credentials (wildcard mode) | `/data/acme/provider.env` (`0600`) | Never shown back, logged or passed on a command line. Scope them as narrowly as your provider allows |
| DNS-provider credentials (node certificates) | `/data/dnschallenge/` (`0600` files) | Read by Headscale as `file:`, so never in `config.yaml`, which Headplane reads. Never shown back. Scope them to the MagicDNS base domain's zone |

All of the above is included in StartOS backups, which are encrypted.

## Residual risks

- **Plain-HTTP addresses:** on a plain-HTTP address of the admin UI (LAN `http://`, Tor `.onion`) the StartOS gate password is sent without TLS, and so is an API key sent to the control server's LAN `http://` address. Use the HTTPS addresses.
- **API exposure:** `/api/v1` is reachable on the public control address, as upstream; it requires an API key.
- **The admin UI gate is not a boundary inside the server:** another service on the same StartOS can reach Headplane directly, without the gate. Headplane's own API-key login still applies.
- **Root action containers:** `headscale-cli` runs as root and sees the whole `main` volume, as admin actions need.
- **Tailscale's infrastructure:** devices that can't connect directly relay their (end-to-end encrypted) traffic through Tailscale's public relays; Headscale fetches Tailscale's relay map.
- **Hostname visibility:** a wildcard certificate hides the hostname from CT logs only. DNS, TLS SNI and passive-DNS datasets still show it ([guide](docs/wildcard-certificate.md)).
- **CI trust:** CI uses Start9's reusable workflows at `@master` ([ADR 0010](docs/adr/0010-ci-reusable-workflows-master.md)).
- **Supply chain:** no upstream image is signed. Digest pinning and the cross-registry check are the available controls.
