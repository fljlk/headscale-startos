# DESIGN: headscale-startos (Phase 1, 2026-12-01)

**Status:** proposal for ⛔ CHECKPOINT 2.

**Inputs:**
- `docs/RECON.md`.
- The user decisions at CHECKPOINT 1, recorded in `docs/PROGRESS.md`.
- SDK 4.1.0 docs and source at `start-sdk/v4.1.0`.
- Headscale source at `v0.29.7` (`c9cf210b`).

**Labels:**
- Each decision is labelled **[Convention]** (Start9 docs or reference packages), **[Upstream]** (Headscale's own default or rule) or **[Own]** (decided for this package).
- Facts not yet proven on a real StartOS box are marked **[verify]**, and listed in §14.

Decision records: `docs/adr/` (0001–0010).

## 1. Goals and non-goals

**Goals**
- Run Headscale v0.29.x on StartOS 0.4.2+ (x86_64, aarch64) as a self-hosted Tailscale control server, safe by default.
- The package is generic: it works with any domain and any DNS host. Nothing specific to an operator is in the code or the repo (ADR 0009).
- **End test:** sideload on the developer's StartOS server, then log in that server's community Tailscale service to this Headscale, with no risk to the server (§13).

**Non-goals (v1)**
- Embedded DERP/STUN relay; upstream's default remains Tailscale's public DERP map.
- Remote gRPC API and API keys; third-party admin UIs.
- OIDC login; PostgreSQL; riscv64; `http://` or non-443 control URLs.

## 2. Architecture overview

```
Internet ─443─► router (port forward) ─► StartOS TLS listener (SNI routing)
                                              │
            mode A (default): TLS terminated by StartOS, raw TCP ─►┐
            mode B (opt-in) : TLS passed through untouched ───────►┤
                                                                   ▼
                                     headscale container  [::]:8080
                                     ├─ headscale serve   (daemon)
                                     ├─ lego renew loop   (daemon, mode B only)
                                     └─ unix socket ◄── StartOS actions (headscale CLI in temp subcontainers)
```

**Images** (ADR 0006, digest-pinned):
- `headscale`: `headscale/headscale:0.29.7`, distroless. Entrypoint `/ko-app/headscale`.
- `lego`: `goacme/lego`, Alpine (has `/bin/sh`). The version is the newest release at least 14 days old when Phase 3 starts; today that is v5.7.0 or older, since v5.8.x was released between 2026-11-27 and 2026-11-30.
  - It is packaged for both modes, but runs only in mode B.
  - It also serves as the "has a shell" image for the root-only `chown` oneshot, if the idmap approach fails (§6).

**Volume:** one volume, `main`, mounted at `/data`. **[Own]** One volume keeps backup and restore atomic.

| Path | Content | Created by |
|---|---|---|
| `/data/store.json` | Package state: certificate mode, DNS options, node expiry, ACME settings without secrets | init (install) |
| `/data/config/config.yaml` | Generated Headscale config | file model, every start |
| `/data/config/policy.hujson` | Access policy (seeded on install) | init (install), "Edit access policy" action |
| `/data/headscale/db.sqlite` (+`-wal`, `-shm`) | Headscale database | Headscale |
| `/data/headscale/noise_private.key` | Server identity that clients pin | Headscale (first start) |
| `/data/run/headscale.sock` | CLI socket (`0770`) | Headscale |
| `/data/acme/` | lego account key, certificates (`wildcard.{crt,key,json}`), `provider.env` (`0600`) | lego (mode B) |

Headscale is started as `headscale serve -c /data/config/config.yaml`.

## 3. Network and TLS

**One interface** (ADR 0001): "Control server", type `api`, internal port 8080. `listen_addr: "[::]:8080"`, because the SDK requires IPv6 listening for non-proxied bindings.

| | Mode A: StartOS certificate (default) | Mode B: wildcard via DNS-01 (opt-in) |
|---|---|---|
| Binding | `protocol: null`, `addSsl: { alpn: ['http/1.1'], preferredExternalPort: 443 }` | `protocol: null`, `secure: { ssl: true }`, `addSsl: null`, `preferredExternalPort: 443` |
| Who serves TLS | StartOS (its ACME, per-name LE certificate) | Headscale (`tls_cert_path`/`tls_key_path`) |
| Hostname in CT logs | Yes, exact name | Only `*.<zone>` |
| Stored secret | None | DNS credential (scope it, ADR 0002) |
| Origin | [Convention] ACME, [Own] raw-TCP binding | [Own] |

- **Choosing the mode:** `setupInterfaces` reads `store.certMode` with `.const()` and exports the matching binding. It re-runs on change and revokes the other one ([Convention] reactive interfaces, `interfaces.md:172-174`).
- **Public 443 sharing:**
  - Ports ≤1024 belong to StartOS's own listener, which SNI-routes TLS ports (`forward.rs`).
  - For mode A this is the documented path.
  - For mode B, the docs say StartOS "still fronts the port with one of its TLS listeners" and routes by SNI.
  - **Source-confirmed (2026-12-01):** passthrough and terminating bindings register their public domains in the same SNI vhost table, keyed by `(hostname, port)` (`start-core/src/net/net_controller.rs:341-392, 676-700`). A passthrough public domain on 443 therefore shares 443 with other services' domains, and StartOS skips ACME for it.
  - Still a Phase 4 test on a real StartOS.
- **Exposure:** what is reachable, and from where, is the operator's choice in StartOS. The package never claims to publish anything ([Convention]). The README describes the router port-forward and StartTunnel options neutrally.
- **NAT loopback:** the server's own Tailscale service reaches Headscale through its public name. That needs NAT loopback on the router, or StartTunnel. The README documents it.

## 4. `server_url` (ADR 0003)

- **Source:** `sdk.setupPrimaryUrl({ id: 'primary-url', hostId, interfaceId, ssl: true, fallback: false, filter })`, plus `primaryUrl.setupTask('critical', { reason })` ([Convention], `recipe-primary-url.md`). `setupMain` refuses to start on `null`.
- **Pre-start validation** ([Own]; pure TypeScript, unit-tested):
  - scheme `https`;
  - port 443 or absent;
  - host is a domain, not an IP, `.local` or `.onion`;
  - `base_domain` is not equal to the host or a suffix of it;
  - in mode B, the host is exactly one label under the wildcard zone.
- **On a validation failure,** the daemon is not started, and a health check shows the reason. The design avoids a crash loop.

## 5. Headscale configuration (ADR 0004, 0005, 0008)

Generated from a zod file model ([Convention] pattern).

**Fixed keys:**

| Key | Value | Why |
|---|---|---|
| `server_url` | primary URL | §4 |
| `listen_addr` | `[::]:8080` | SDK IPv6 rule |
| `metrics_listen_addr` | `""` | **S3:** `/metrics` unauthenticated, `/debug/statsviz` admits RFC1918 |
| `grpc_listen_addr` | `127.0.0.1:50443` | **S2:** gRPC only starts in mode B (TLS on); loopback only |
| `grpc_allow_insecure` | `false` | S2 |
| `noise.private_key_path` | `/data/headscale/noise_private.key` | |
| `prefixes` | upstream (`100.64.0.0/10`, `fd7a:115c:a1e0::/48`), allocation `sequential` | [Upstream] |
| `derp.server.enabled` | `false`; `derp.urls` = Tailscale default map, `auto_update_enabled: true` | **S9**, [Upstream] |
| `database` | sqlite, `/data/headscale/db.sqlite`, WAL on | [Upstream] |
| `tls_cert_path` / `tls_key_path` | empty (A) / lego output (B) | §3 |
| `policy` | `mode: file`, `path: /data/config/policy.hujson` | **S1** |
| `unix_socket` / `_permission` | `/data/run/headscale.sock` / `"0770"` | admin via actions |
| `disable_check_updates` | `true` | **S4:** updates come through StartOS |
| `logtail.enabled` | `false` | [Upstream] default, kept explicit |
| `log.level` | `info` | |

**User-settable keys, through actions:**

| Key | Default | Notes |
|---|---|---|
| `dns.magic_dns` | `true` | |
| `dns.base_domain` | `tailnet.internal` | Never collides with a public `server_url` |
| `dns.override_local_dns` | `false` | **S13:** no forced third-party resolver |
| `dns.nameservers.global` | `[]` | |
| `node.expiry` | `0` | **S14:** upstream default kept, adjustable |
| `taildrop.enabled` | `true` | [Upstream] |

## 6. Processes (`setupMain`)

1. **`chown` oneshot (only if needed, [verify]):**
   - First choice: run Headscale as UID **65532** (distroless `nonroot`) and map volume ownership with the mount `idmap` option (`main.md:520-531`).
   - Fallback: a root oneshot in the `lego` image that runs `chown -R 65532:65532 /data` ([Convention], Nextcloud pattern).
   - If neither works, Headscale stays UID 0, documented as a limitation (**S8**).
2. **`configtest` oneshot:** `headscale configtest -c …`, so a bad config fails fast with a clear health message.
3. **`acme-issue` oneshot (mode B):** if `/data/acme` has no valid certificate for `*.<zone>`, run `lego run --dns <provider> --env-file /data/acme/provider.env -d '*.<zone>'` (staging or production per settings).
4. **`headscale` daemon:**
   - Requires items 1–3.
   - Readiness: `runHealthScript(['headscale','health'])` over the socket, which works in both modes.
   - Grace period: 30 s.
5. **`acme-renew` daemon (mode B):**
   - An `sh` loop: `lego run …` (it renews only when due), then sleep for 12 h ± jitter.
   - **Implemented (2026-12-05):** `main` returns `sdk.Daemons.dynamic`, which restarts only daemons whose definition or `uses` changed. It watches `wildcard.json`, which lego writes after the `.crt` and `.key`, and passes it to `configtest` and `headscale` as `uses`. A renewal therefore restarts only those two, never pairing a new certificate with the old key. Headscale loads certificates only at startup (`app.go:1119`).

**Health checks shown to the user:**
- **Control server:** the readiness check above.
- **Certificate (mode B):** days left. Warns under 14 days and fails when expired.
- **Address:** success-with-message when everything is valid; otherwise the validation error from §4.

## 7. Actions

All CLI actions run `headscale` in `sdk.SubContainer.withTemp` with `/data` mounted, talking to the socket ([Convention], Tailscale wrapper).
- Secrets are passed through `0600` files, never argv.
- No action logs secret values.

| Action | Purpose | Notes |
|---|---|---|
| Set Primary URL | Choose `server_url` | SDK-provided; critical task on install; warns that changing it forces every node to log in again |
| Create user / Delete user / List users | User management | Delete refuses while the user still has nodes, unless forced |
| **Create auth key** | Pre-auth key for a new device | **S6:** defaults are non-reusable, expiry 1 h, not ephemeral, optional tags. Result is shown once, `masked: true, copyable: true` |
| Approve login request | `headscale auth approve --auth-id …` | For devices using the interactive web login |
| List nodes / Rename node / Expire node / Delete node | Node management | Expire = log out a stolen device |
| Approve routes | Subnet routes and exit node | Nothing is auto-approved |
| **Edit access policy** | Replace `policy.hujson` | Validated with `headscale policy check` before it replaces the live file. Shows the current policy as the prefilled value |
| DNS settings | `base_domain`, `override_local_dns`, global nameservers | Collision rule validated; privacy warning on forcing resolvers |
| Node key expiry | `node.expiry` | Explains the lock-out trade-off for headless nodes |
| **Certificate mode** | A or B; in B: lego provider, credentials (masked, `KEY=VALUE` lines), email, CA (staging or production) | Credentials go only to `provider.env` (`0600`). The action never echoes them back; it shows "set" or "not set" |
| Certificate status (mode B) | Expiry, ACME account URL, a suggested CAA `issuewild` record | Helps with ADR 0002 hardening |

Tasks: the critical primary-URL task, and in mode B a critical "complete certificate settings" task when settings are missing.

## 8. Install, restore and update

- **`setupOnInit`, `install`** ([Convention] `merge`, not `write`):
  - seed `store.json` with the defaults;
  - seed `policy.hujson` with the same-user-only grant (ADR 0004).
- **Restore:** the volume is restored whole. On the next start, `config.yaml` is regenerated from `store.json`.
- **Update:**
  - The version graph only accepts updates from the previous Headscale minor (ADR 0007).
  - **Skipped minors (amended 2026-12-05):** Headscale itself refuses to start on a database more than one minor behind (`hscontrol/db/versioncheck.go`). The service then fails at the `configtest` step, with the reason in the logs. A package-side guard with a friendlier message will ship with the first release that crosses a minor, since nothing can be skipped before then.
- **First version:** `0.29.7:0`, with `down: IMPOSSIBLE`.

## 9. Backups

- **What is backed up:** `sdk.Backups.ofVolumes('main')` ([Convention]). It includes the database, the Noise key, the policy, the config, `store.json`, and the lego account, certificates and credentials.
- **Consistency:** StartOS stops the service before a backup (`recipe-backups.md`), so the SQLite files are consistent without a dump hook.
- **Secrets in backups:** the backup contains the DNS credential and the Noise key. StartOS backups are encrypted; the README says so.

## 10. Security defaults (RECON §6b, finalized)

| # | Final decision |
|---|---|
| S1 | Seeded same-user-only policy (`autogroup:member` → `autogroup:self`); edits validated (ADR 0004) |
| S2 | gRPC on loopback, and only in mode B; no API keys (ADR 0005) |
| S3 | Metrics/debug listener disabled |
| S4 | `disable_check_updates: true` |
| S5 | `server_url` must be public HTTPS on 443; validated before start (ADR 0003) |
| S6 | Auth keys: single-use, 1 h, shown once and masked, never stored or logged by the package |
| S7 | All images digest-pinned; Docker Hub vs GHCR cross-check in CI (ADR 0006) |
| S8 | Non-root (UID 65532) via `idmap` or `chown`, else documented limitation **[verify]** |
| S9 | Embedded DERP off |
| S10 | One minor at a time; pre-upgrade backup advice; Headscale's own skipped-minor refusal at start (ADR 0007) |
| S11 | LICENSE and manifest both BSD-3-Clause |
| S12 | gitleaks pre-commit and CI; Dependabot for npm and Actions (SHA-pinned third-party actions) |
| S13 | Clients keep their own DNS; no third-party resolver forced (ADR 0008) |
| S14 | Node expiry kept at upstream `0`, with an action to set it (ADR 0008) |
| S15 *(new)* | Optional wildcard certificate hides the hostname from CT; scoped-credential and CAA guidance (ADR 0002) |
| S16 *(new)* | No operator data in the repo; gitleaks custom rule (ADR 0009) |

## 11. Threat model (STRIDE-lite)

| Threat | Example | Mitigation |
|---|---|---|
| **S**poofing | Attacker registers a device | Preauth keys are single-use and short-lived; interactive logins need explicit approval; no open registration |
| | Attacker impersonates the server | TLS with a public CA; clients pin the Noise key; the Noise key is backed up so it is never silently regenerated |
| **T**ampering | Policy edited into allow-all | Only the StartOS admin can run actions; policy is validated; seeded default is not allow-all |
| | Image swapped upstream | Digest pins; cross-registry check |
| **R**epudiation | Who added a node? | Headscale keeps node and user records; StartOS keeps its action log. No additional audit log in v1 (limitation) |
| **I**nformation disclosure | Hostname or home IP discovered via CT | Mode B (wildcard); residual leaks via SNI, passive DNS and the A record are documented |
| | Metrics or debug leak | Listener disabled |
| | Secrets in logs or argv | `0600` files; masked results; the CI secret scan |
| | DNS credential stolen from the box | Scoped token, CNAME delegation, CAA `accounturi` (ADR 0002); encrypted backups |
| **D**enial of service | Bad config or policy bricks the service | `configtest` oneshot; policy check before apply; health messages instead of crash loops |
| | Certificate expiry | Renew loop; expiry health check |
| | Skipped minor version | Version graph; Headscale refuses a skipped minor at start |
| **E**levation of privilege | Another StartOS service talks to gRPC or the socket | gRPC on loopback; socket on the private volume; only the `api` port is bound on the bridge |
| | Container escape as root | Non-root if feasible (S8) |

The coordinator is the crown jewel: whoever controls Headscale can add nodes to every user's tailnet. Tailscale traffic itself stays end-to-end WireGuard and never passes through Headscale.

## 12. Repo and tooling (for Phase 2)

- **Template:** imported from `start-sdk/v4.1.0` `docs/package-template` as the first commit; our changes follow in Conventional Commits.
- **Required docs:**
  - `README.md` with the Start9 skeleton, including "Volume and Data Layout", "Actions" and "Installation and First-Run Flow";
  - `instructions.md`;
  - `UPDATING.md` with the pin procedure and one-minor checklist;
  - `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`;
  - `LICENSE` (BSD-3-Clause).
- **Tooling:**
  - TypeScript strict (the SDK tsconfig), with eslint and prettier (SDK config);
  - `node --test` unit tests for the pure modules: config generation, URL validation, policy seed, version guard, `provider.env` writer;
  - pre-commit with gitleaks and the custom operator-domain rule kept in an untracked config;
  - Dependabot;
  - CI: the Start9 workflows `@master` (ADR 0010), plus our lint, test, gitleaks and pin-check jobs with SHA-pinned actions.
- `package-lock.json` is committed, and `npm ci` is used everywhere.

## 13. Verification and end-test plan (Phases 4–5)

**Phase 4 gates, all before anything touches the production server:**

1. `tsc --noEmit`, lint, unit tests and `make x86 arm` all green.
2. **Local run:** the pinned Headscale image starts with the generated config, `configtest` passes, and the CLI works through the socket.
   - A local Tailscale client container can log in to it through a local TLS terminator that does raw TCP. This tests the `/ts2021` upgrade through a non-HTTP-aware proxy, which approximates mode A.
3. **Docker rehearsal on the PC.** The user declined both a production backup and a local StartOS VM (2026-12-01), so everything Docker can reproduce is tested here, using the exact pinned images and the configs our code generates:
   - Headscale starts; `configtest`, `health` and every action's CLI command run against the socket; the policy check rejects a bad policy; a bad config gives a clear error.
   - **StartOS proxy emulation:**
     - Mode A: a TLS-terminating raw-TCP proxy (HAProxy `mode tcp` + `ssl`).
     - Mode B: an SNI-passthrough proxy (HAProxy `mode tcp` + `req.ssl_sni`).
     - In both cases, Dockerized Tailscale clients log in and ping each other. This approximates V1 and V2.
   - **Mode B certificate:** a real lego DNS-01 run against Let's Encrypt **staging** through the operator's CNAME-delegated challenge zone. It needs no inbound connection. Then the renew loop, deploy hook and Headscale restart.
   - **Admin UI:** Headplane against Headscale; API-key login; a policy edit through the UI in file mode.
   - **Non-root:** Headscale as UID 65532 on a root-owned bind mount, via the `chown` path. Testing the `idmap` path needs StartOS.
   - **Packaging:** the package builds (`make x86 arm`); manifest and digests inspected.
   - **Not testable without StartOS:** the real StartOS proxy (V1, V2), `idmap` (V4), the primary-URL filter (V5), version-graph behaviour (V6), backups, and the install/uninstall lifecycle. Each is covered in the staged production rollout below, in the safest order.
4. **Server pre-flight (read-only):**
   - free disk and RAM;
   - StartOS version;
   - no existing service using the package id;
   - current port-forward and ACME state;
   - **no backup** (user's decision on 2026-12-01). Mitigation: the VM rehearsal in gate 3 must pass in full first. The production install only adds an isolated package container, and uninstalling it removes it.

**Phase 5 on the production server: staged rollout.** Every stage needs your approval, and the next one starts only when the current one is green. Uninstalling is the rollback at each stage.

- **Stage 1, private only:**
  - Sideload. Nothing is public; no DNS record or router change exists yet.
  - Check service start, health checks and actions, and the admin UI on the LAN.
  - Over the LAN address, a Dockerized Tailscale client on the PC, trusting the StartOS root CA we already hold, logs in. This tests the **real** StartOS proxy (V1) with no public exposure, and without touching the existing Tailscale service.
  - Run a backup of the Headscale service alone, then a restore.
- **Stage 2, public:** the DNS records and the router forward; mode B with LE staging, then production; a spare client from outside the LAN.
- **Stage 3:** switch the StartOS Tailscale service, as described below.

Details for stages 2 and 3:

- **Before:**
  1. Record how the server is reached remotely today. If remote access depends on the Tailscale service, keep a LAN path (you at home) for the whole test.
  2. DNS records (challenge CNAME, CAA, A) and the router 443 forward are your actions, guided step by step.
- **The test itself:**
  1. Sideload the package.
  2. Mode B with Let's Encrypt **staging** first, then production.
  3. Create a user and an auth key.
  4. Log a **spare client** (phone or laptop) in first.
  5. Only then point the StartOS Tailscale service at Headscale. Its Sign In action has a login-server field.
  6. Verify the connection both ways.
- **Rollback:**
  - In the Tailscale service, sign in again to the previous tailnet.
  - Uninstall Headscale.
  - Remove the router forward and the DNS records.
  - Each step is listed in `docs/TEST-REPORT.md` beforehand.

## 13b. Decisions from the CHECKPOINT 2 review (2026-12-01): UI and upstream watch accepted (ADR 0011, 0012)

- **Admin web UI.** The user asked whether one is possible. Headscale ships none; upstream lists third-party UIs (`docs/ref/integration/web-ui.md`). **Accepted:** **Headplane** (`tale/headplane`, MIT, about 3.4k stars, v0.8.2 from 2026-10-22, active), as an optional second interface "Admin UI" of type `ui` in this package.
  - **Network:** HTTP-proxied by StartOS. Recommended private-only; the interface description warns against publishing it.
  - **Edge password:** a StartOS **`proxy.auth` basic gate**, generated at install and rotatable by an action (SDK `interfaces.md`, *Authenticating at the Proxy*). StartOS checks it before any request reaches Headplane.
  - **Headscale access:** Headplane talks to `http://127.0.0.1:8080` inside the service with a Headscale **API key**. The package creates the key with a short expiry and rotates it at start; it is stored `0600`.
  - **Config:** Headscale's config is mounted read-only, and Headplane's config editing and integrations stay disabled, since the package owns the config (ADR 0004).
  - **Trade-off:** an API key now exists, and `/api/v1` is also reachable on the public control-server address. The key is admin-equivalent, so short expiry and rotation limit the exposure. This supersedes part of ADR 0005 if accepted.
  - **To verify:** Headplane's compatibility with Headscale 0.29, its login options (API key or OIDC), and an image digest.
- **Upstream watch** (answers "how do packages get updates"):
  - **How StartOS updates reach users:** a maintainer bumps the pin following `UPDATING.md` ([Convention], `maintaining-a-package.md` *Chasing upstream*). For community packages, a PR to the Start9-Community fork is built and published to community-beta on merge, then promoted. StartOS users see the update in the marketplace and apply it; the StartOS docs describe no automatic service updates.
  - **[Own]** A weekly scheduled workflow (read-only token) opens a GitHub issue when Headscale, lego or Headplane publish a new stable release, with the one-minor reminder. No auto-PR: the bump needs human review.

## 14. To verify in Phase 3 or 4 (risks)

| # | Item | If it fails |
|---|---|---|
| V1 | `/ts2021` upgrade passes StartOS raw-TCP TLS termination (mode A) | Try the HTTP proxy binding; else make mode B the only mode |
| V2 | Passthrough binding served on public 443 via SNI (mode B). Source-confirmed; still to test | Mode B documented as "needs StartTunnel or a free 443", or dropped |
| V10 | Headplane policy editing with `policy.mode: file` | Switch to `policy.mode: database` and run the policy action through `headscale policy set` |
| V3 | `dockerTag` accepts `name@sha256:…` at pack time | **Resolved 2026-12-01:** it doesn't. Pins moved to `images/*.Dockerfile` `FROM` lines (ADR 0006) |
| V4 | `idmap` / non-root works for Headscale on the volume | `chown` oneshot; else UID 0 limitation |
| V5 | `setupPrimaryUrl` filter can express "public domain only" | **Resolved:** `filter: { visibility: 'public', kind: 'domain' }`; the pre-start check validates as well |
| V6 | Version graph can refuse multi-minor jumps | Deferred to the first minor upgrade. Headscale itself refuses a skipped minor at start (`versioncheck.go`) |
| V7 | lego deploy hook can write `state.json` from the Alpine image | **Superseded:** no hook is needed. `wildcard.json`, written last by lego, is the restart trigger |
| V8 | Headscale runs `configtest` and `health` without a running server (configtest) or over the socket from a temp subcontainer (health) | Adjust the commands |
