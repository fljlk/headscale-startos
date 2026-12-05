# 0011 — Bundle Headplane as an optional, private admin UI

- Status: Proposed (user approved the UI on 2026-12-01)
- Origin: **Own choice.** It uses the SDK's `proxy.auth` gate, which is a StartOS convention.
- Date: 2026-12-01
- Amends: ADR 0005 (API keys now exist)

## Context

Headscale has no web UI; upstream lists third-party ones (`docs/ref/integration/web-ui.md`). **Headplane** (`tale/headplane`) is MIT-licensed, actively maintained, and at v0.8.2 (2026-10-22). Its source handles Headscale 0.29 API changes, for example `capabilities.ts` and `nodes.ts`.

Headplane users sign in by pasting a Headscale **API key**, or through OIDC. Its server-side features (OIDC, agent) need `headscale.api_key_path`. Secrets can be supplied as `*_path` files (`docs/configuration/index.md`).

The image is `ghcr.io/tale/headplane:0.8.2`:
- index `sha256:b053a0a6…6faa`
- amd64 `sha256:df325c86…f04a`
- arm64 `sha256:47234275…9681`

## Decision

- **Daemon:** a second daemon, `headplane`, with its own image (digest-pinned, ADR 0006). It requires the `headscale` daemon. Configuration:
  - `headscale.url: http://127.0.0.1:8080` in StartOS-certificate mode, since subcontainers share the service's network namespace. In wildcard mode Headscale serves TLS valid only for the public name, so Headplane calls the public URL instead; that needs NAT loopback or StartTunnel (amended 2026-12-05);
  - `headscale.config_path` pointing at the generated `config.yaml`, mounted **read-only**;
  - `cookie_secret_path` pointing at a `0600` file generated at install;
  - integrations (docker, kubernetes, proc, agent) and OIDC all **off**.
- **Interface:** a second interface, "Admin UI", of type `ui`. It is HTTP-proxied by StartOS with a **`proxy.auth` basic gate**: the username `admin` and a password generated at install. An action shows the password (masked) and another rotates it. Its description says to keep it private.
- **Signing in:** the "Create admin UI login key" action creates a Headscale API key (default expiry 30 days) and returns it once, masked. That key is what the user pastes into Headplane's login page.
- **Revoking keys:** an "Expire admin UI keys" action expires all API keys.
- **Running without the UI:** a setting can disable the UI entirely. It is on by default, because the user wants it.

## Consequences

- **Two layers in front of the UI:** the StartOS password gate first, then Headplane's API-key login.
- **API keys are admin-equivalent,** and `/api/v1` is reachable on the public control-server address. Short expiry, the "expire all" action and masked one-time display limit the exposure. This is documented in `SECURITY.md`.
- **Config changes stay in actions:** Headplane's own config editing is unavailable because the file is read-only. Policy edits made in Headplane go through Headscale's API; in `policy.mode: file`, Headscale rejects them.
  - **[verify]** How Headplane shows this. An alternative is switching to `policy.mode: database` so both the UI and the action can edit the policy; decide in Phase 3.
- **One more Node.js image to track:** it is added to the upstream watch (ADR 0012).
