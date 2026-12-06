# 0011 — Bundle Headplane as an optional, private admin UI

- Status: Accepted
- Origin: **Own choice.** It uses the SDK's `proxy.auth` gate, which is a StartOS convention.
- Date: 2026-12-01
- Amends: ADR 0005 (API keys and a second interface now exist)

## Context

Headscale has no web UI; upstream lists third-party ones (`docs/ref/integration/web-ui.md`). **Headplane** (`tale/headplane`) is MIT-licensed, actively maintained, and handles Headscale 0.29 API changes.

Headplane users sign in by pasting a Headscale **API key**, or through OIDC. Its server-side features (OIDC, agent) need `headscale.api_key_path`. Secrets can be supplied as `*_path` files (`docs/configuration/index.md`).

## Decision

- **Daemon:** a second daemon, `headplane`, with its own image (digest-pinned, [ADR 0006](0006-image-pinning.md)). It requires the `headscale` daemon.
  - `headscale.url` is `http://127.0.0.1:8080` in StartOS-certificate mode, since subcontainers share the service's network namespace. In wildcard mode Headscale's certificate is valid only for the public name, so Headplane calls the public URL (hence NAT loopback or StartTunnel).
  - `headscale.config_path` points at the generated `config.yaml`, mounted **read-only**.
  - `cookie_secret_path` points at a `0600` file generated at install.
  - Integrations (docker, kubernetes, proc, agent) and OIDC are all **off**.
- **Interface:** a second interface, `admin-ui`, behind StartOS's **`proxy.auth` basic gate** (user `admin`, a password generated at install, rotatable by action).
- **Signing in:** **Create Admin UI Login Key** makes a Headscale API key (30 days) and returns it once, masked. **Expire All API Keys** revokes them all.
- **Running without the UI:** a setting disables it entirely. It is on by default.
- **Policy mode stays `file`.** Headplane edits policy through Headscale's API, which rejects that in file mode; users use **Edit Access Policy** instead (README, *Limitations and Differences*). `policy.mode: database` was not adopted: the action keeps the validate-then-replace flow of [ADR 0004](0004-package-owned-config-and-policy.md).

## Consequences

- **Two layers in front of the UI:** the StartOS password gate first, then Headplane's API-key login.
- **API keys are admin-equivalent,** and `/api/v1` is reachable on the public control-server address. Short expiry, expire-all and masked one-time display limit the exposure ([SECURITY.md](../../SECURITY.md#residual-risks)).
- **Config changes stay in actions:** Headplane's own config editing is unavailable because the file is read-only.
- **One more Node.js image to track:** it is in the upstream watch ([ADR 0012](0012-upstream-release-watch.md)).
