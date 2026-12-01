# 0004 — The package owns `config.yaml`; seed a same-user-only policy

- Status: Proposed
- Origin: **Own choice.** Config ownership follows the convention of other wrappers (a file model, with settings changed by actions). The default policy is ours.
- Date: 2026-12-01

## Context

- **Config:** Headscale reads one YAML file, and any key can also be set through a `HEADSCALE_*` environment variable. Wrappers usually generate the file from a typed file model and expose a few settings through actions.
- **Policy:** with no policy, or a policy without `acls`/`grants`, Headscale **allows all** traffic between all nodes (upstream `docs/ref/policy.md`). An invalid policy at startup is fatal; an invalid policy on reload is logged and the old one kept.

## Decision

- **Config file:** `config.yaml` is generated from a zod file model with `.catch()` defaults. Security-relevant keys are **hard-coded** and cannot be changed through actions:
  - `listen_addr`
  - `grpc_listen_addr`
  - `metrics_listen_addr`
  - `unix_socket`
  - `noise.private_key_path`
  - `database`
  - `disable_check_updates: true`
  - `logtail.enabled: false`
  - `policy.mode: file`

  User-facing settings, such as the DNS options and node expiry, change only through validated actions.
- **Policy file:** `policy.hujson` lives on the volume. It is seeded on install with:

  ```json
  { "grants": [ { "src": ["autogroup:member"], "dst": ["autogroup:self"], "ip": ["*"] } ] }
  ```

  Each user's devices can reach only that user's own devices. Upstream documents this pattern and warns it is inefficient only for large deployments.
- **Editing the policy:** an "Edit access policy" action stores a candidate file, runs `headscale policy check -f` in a temporary subcontainer, and only then replaces the live file and restarts. A rejected policy never reaches the live file.
- **No raw-config escape hatch in v1.** Operators who need other keys open an issue, and the key gets a typed setting.

## Consequences

- No silent allow-all. A single-user home setup behaves as expected: all of my own devices see each other. Adding a second user isolates them by default.
- `autogroup:self` does not include tagged nodes. The README explains how to grant access to tagged servers.
- Hard-coded keys mean upstream config changes need a package release. This is acceptable, since minor upgrades already need one (ADR 0007).
