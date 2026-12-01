# 0005 — Admin only through actions over the unix socket; no gRPC, metrics or debug exposure

- Status: Proposed — amended by ADR 0011 (API keys for the admin UI)
- Origin: **Own choice.** It tightens upstream defaults; the Tailscale wrapper uses the same socket-plus-CLI pattern.
- Date: 2026-12-01

## Context

Headscale's admin paths and how they behave in v0.29.7:

- **Unix socket:** the CLI talks to the server over `unix_socket` (mode `0770`).
- **Remote gRPC:** it starts only when Headscale serves TLS itself or `grpc_allow_insecure` is set (`app.go:805`). It listens on `grpc_listen_addr`, which defaults to `:50443` (all interfaces), and is authenticated by API keys.
- **Metrics and debug:** `metrics_listen_addr` serves `/metrics` without authentication. `/debug/statsviz` admits RFC1918 clients.
- **Container bridge:** every StartOS service shares one bridge, so another service can reach any port the container binds on its bridge address (SDK `interfaces.md`).

## Decision

- **Socket path:** `unix_socket: /var/run/headscale/headscale.sock`, inside the service's subcontainer filesystem. Actions reach it through a shared mount.
- **gRPC:** `grpc_listen_addr: 127.0.0.1:50443` and `grpc_allow_insecure: false`. In mode A, gRPC doesn't start at all. In mode B, it listens on loopback only. **No API keys** are created by the package.
- **Metrics:** `metrics_listen_addr: ""` (disabled).
- **Exported interfaces:** exactly one, the control-protocol port. There is no web UI.
- **Admin tasks:** user management, auth keys, nodes, routes and policy are all StartOS actions. Each runs the `headscale` CLI against the socket in a temporary subcontainer.
- **Secrets in actions:** a new auth key is returned once, **masked and copyable**. It is never logged or stored by the package; Headscale itself keeps only a bcrypt hash.

## Consequences

- Third-party admin UIs that need gRPC and an API key are unsupported in v1. A future opt-in could add them as a separate, private-only interface.
- **[inference]** If upstream adds a new listener in a later version, it must be reviewed during the upgrade (`UPDATING.md` checklist).
