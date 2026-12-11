# 0005 — Admin only through actions over the unix socket; no gRPC, metrics or debug exposure

- Status: Accepted, amended by ADR 0011 (API keys and a second interface for the admin UI)
- Origin: **Own choice.** It tightens upstream defaults; the Tailscale wrapper uses the same socket-plus-CLI pattern.
- Date: 2026-12-01

## Context

Headscale's admin paths and how they behave in v0.29.7:

- **Unix socket:** the CLI talks to the server over `unix_socket` (mode `0770`).
- **Remote gRPC:** it starts only when Headscale serves TLS itself or `grpc_allow_insecure` is set. It listens on `grpc_listen_addr`, which defaults to `:50443` (all interfaces), and is authenticated by API keys.
- **Metrics and debug:** `metrics_listen_addr` serves `/metrics` without authentication. `/debug/statsviz` admits RFC1918 clients.
- **Container bridge:** every StartOS service shares one bridge, so another service can reach any port the container binds on its bridge address (SDK `interfaces.md`).

## Decision

- **Socket:** `unix_socket` lives inside the service's subcontainer filesystem. Actions reach it through a shared mount.
- **gRPC:** `grpc_listen_addr: 127.0.0.1:50443` and `grpc_allow_insecure: false`. In StartOS-certificate mode gRPC doesn't start at all. In wildcard mode it listens on loopback only. Headscale 0.30 removed gRPC and these keys ([ADR 0013](0013-headscale-from-pinned-commit.md)), so the package no longer writes them.
- **Metrics:** `metrics_listen_addr: ""` (disabled).
- **Exported interfaces:** the control-protocol port only. [ADR 0011](0011-headplane-admin-ui.md) adds the optional admin UI.
- **Admin tasks:** StartOS actions, each running the `headscale` CLI against the socket in a temporary subcontainer.
- **Secrets in actions:** a new auth key is returned once, masked and copyable, and never logged or stored by the package ([SECURITY.md](../../SECURITY.md#sensitive-material-on-the-server)).
- **API keys:** none by default. ADR 0011 creates them only on request, for the admin UI.

## Consequences

- Third-party admin UIs that need gRPC and an API key stay unsupported. Headplane (ADR 0011) is the one exception, and it talks to the REST API on the control port.
- A listener added by a later upstream version must be reviewed during the upgrade ([`UPDATING.md`](../../UPDATING.md)).
