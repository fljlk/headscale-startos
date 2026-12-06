# REVIEW: Phase 4 verification (2026-12-05)

**Status:** for ⛔ CHECKPOINT 3.

**Scope:** the package at commit `f0be2d3` and later (Headscale 0.29.8, SDK 4.1.0).

**Methods:**
1. **Self-review** while implementing.
2. **An independent code review** by a separate reviewer reading the code cold against the SDK, Headscale and Headplane sources.
3. **29 unit tests** (`npm test`).
4. **Docker tests** on a workstation (`test/docker/`) using the package's own config generators, pinned images, UIDs and mounts.

Nothing was installed on the production server.

## 1. Findings and fixes

Severity reflects impact on a real install.

| # | Severity | Finding | Found by | Status |
|---|---|---|---|---|
| F1 | High | The renewal loop spliced lego arguments into an `sh -c` string; an unvalidated contact email could inject shell commands next to the DNS credentials | Self-review (refactor for tests); also the independent review | **Fixed** `587927c`: positional `"$@"`, plus email validation. Unit test includes an injection attempt |
| F2 | High | DNS credentials written with backslash escaping inside single quotes, which lego reads literally, so tokens with `\` or `'` were corrupted and issuance would fail | Docker test T3 (the independent review suspected it) | **Fixed** `a567235`: values written verbatim; a value containing `'` is rejected. Round trip of `$`, space, `#` and `\` verified |
| F3 | High | Headplane refused to start: a disabled `integration.kubernetes` block requires `pod_name` | Docker test T4 | **Fixed** `610c26e`: `integration` section omitted |
| F4 | Medium | lego and Headplane mounted the whole volume as the same UID as Headscale, so they could read the Noise key, database and each other's secrets | Self-review | **Fixed** `a981e46` |
| F5 | Medium | The internet-facing Headscale mounted the whole volume and could read the DNS token, gate password and Headplane secret | Independent review | **Fixed** `2113017`: config (read-only), database, socket, and certificate folder (read-only) only |
| F6 | Medium | A static `Daemons.of` chain restarted every daemon on any watched change; rotating the UI password disconnected all clients | Independent review (confirmed in SDK `Daemons.ts`, `main.md`) | **Fixed** `2113017`: `Daemons.dynamic` with `uses` |
| F7 | Medium-high | Certificate status could suggest a CAA record for the staging account, which blocks production renewals | Independent review | **Fixed** `756f2c3`: configured CA's account only; record offered in production only |
| F8 | Low | Renewal could restart Headscale between lego writing the new `.crt` and `.key` | Independent review | **Fixed** `2113017`: trigger on `wildcard.json`, written last (order observed in T3) |
| F9 | Medium | The i18n extractor ignored prettier's unquoted keys, so a regeneration would shift every translation index | Self-review | **Fixed** `e925412` |
| F10 | Low | DNS credentials kept on disk and in backups after leaving wildcard mode | Independent review | **Fixed** `756f2c3` |
| F11 | Low | Spec drift: DB-version guard promised but not built; ADR 0011 said loopback in wildcard mode; gate password over HTTP undocumented | Independent review | **Docs aligned** `58ac63c`. Package-side guard deferred to the first minor-crossing release; Headscale refuses skipped minors itself |
| F12 | Nit | `config_strict` is not read by Headplane 0.8.2 | Independent review | **Removed** `7804a5b` |
| F13 | (High if true) | Suspected: `lego run` re-issues on every start, causing a restart loop and rate limits | Independent review (suspected) | **Disproved** by T3: second run logs "Skip renewal" |
| F14 | — | A digest in the manifest's `dockerTag` fails at pack time | Phase 3 test (V3) | **Resolved**: digest-pinned `images/*.Dockerfile` (ADR 0006); aarch64 binary verified |
| F15 | Low | DNS settings accepted a base domain clashing with the primary URL, which would stop Headscale at its next start | Phase 5 Stage 1 on StartOS | **Fixed** `8d86d2e`: rejected up front |
| F16 | High | Wildcard issuance could never succeed on StartOS. lego's propagation checks don't work there: (1) containers can't query outside nameservers directly (UDP 53 times out), so the authoritative-server check fails; (2) the system resolver caches the TXT record for its TTL (an hour at deSEC), so after a retry it returns the previous attempt's value. The Docker tests missed it because they pass their own resolver | Phase 5 Stage 2 on StartOS | **Fixed** `19a22ea` (partial), then `d04f852`: no checks, a fixed 180 s wait, then Let's Encrypt validates against the authoritative servers. Staging `*.<zone>` issued on the server in about 3 minutes |
| F17 | Medium | Switching the CA from staging to production kept serving the staging certificate: `lego run` only renews when due, so it skipped the new CA | Phase 5 Stage 2 on StartOS | **Fixed** `e875312`: a certificate from another CA or zone is deleted before `lego run`, and the certificate check reports it until then. Production certificate issued |
| F18 | Low | **Certificate status** showed no ACME account URL, so no CAA record: lego v5 stores it as `registration.accountURL`, the action read v4's `uri` | Phase 5 Stage 2 on StartOS | **Fixed** `cce2c1f`: reads both shapes, https URLs only, one account file |

**Confirmed correct by the independent review against source:**
- every Headscale CLI subcommand and flag used by the actions;
- every config key against `types/config.go`;
- `unix_socket_permission` parsing and the disabled metrics listener;
- Headplane `cookie_secret_path` and read-only config handling;
- `Mounts` `type: 'file'`, the task ids and `proxy.auth`;
- CI (no injection, minimal permissions, SHA pins).

## 2. Test results

| Test | Result |
|---|---|
| Unit tests | 29 pass, covering config generation, URL and domain validation, credential parsing and rendering, lego arguments (including injection), repo conventions |
| `make x86 arm` | Builds; the aarch64 package holds an aarch64 Headscale binary |
| Config acceptance | `configtest` passes as UID 65532 on the generated config, in both modes |
| CLI as actions use it | `health`, `users`, `preauthkeys` (JSON), `apikeys`, `nodes`, `policy check` over the socket from a separate root container; JSON shapes match the code |
| **T1 StartOS-certificate mode** | Three Tailscale v1.104.7 clients log in through HAProxy terminating TLS (`http/1.1` ALPN) and piping raw TCP. `alice`↔`alice` pings directly; `bob` gets "no matching peer" for alice's device (same-user policy, S1). Listeners: `:8080` only, no gRPC or metrics (S2, S3) |
| **T2 wildcard mode** | Same clients through SNI passthrough, with Headscale serving `*.example.test` itself. Same policy result. gRPC on `127.0.0.1:50443` only (S2) |
| **T3 lego DNS-01** | Offline against Pebble 2.10.3: `*.example.test` issued as UID 65532 with only `/data/acme`. Full chain (2 certificates), files `0600`; the second run skips renewal; credentials round-trip exactly |
| **T4 Headplane** | Starts as UID 65532 with its own folder and a read-only `config.yaml`; `/admin/healthz` 200. A 30-day API key logs in (302 → `/admin/machines`, `Secure` cookie); a wrong key is refused. Only warning: config not writable (by design) |
| **T5 failure paths** | Invalid HuJSON is rejected by `policy check` (exit 1), so the action leaves the live policy unchanged. A base-domain clash is rejected by `configtest` (exit 1), behind the package's own validator. Note: a policy naming an unknown user is valid upstream; it matches nothing |

## 3. Verification items (DESIGN §14)

| # | Item | Status |
|---|---|---|
| V1 | `/ts2021` upgrade through TLS termination with raw TCP | **Passed in Docker (T1).** Confirm on real StartOS in Stage 1 |
| V2 | Passthrough on public 443 via SNI | Source-confirmed; **passed in Docker (T2).** Confirm in Stage 2 |
| V3 | Digest in `dockerTag` | Resolved (Dockerfiles) |
| V4 | Non-root on the volume | **Passed** with the root `chown` oneshot (no `idmap` used). Confirm on StartOS |
| V5 | Primary-URL filter for public domains | Resolved in code; confirm the UI in Stage 1 |
| V6 | Version graph and skipped minors | Headscale refuses skipped minors; package guard deferred |
| V7 | Restart trigger after renewal | Superseded (`wildcard.json`) |
| V8 | `configtest` and `health` | **Passed** |
| V10 | Headplane policy editing in file mode | Not exercised in the UI; documented as a limitation (use **Edit access policy**) |

## 4. What only a real StartOS can confirm (staged rollout, DESIGN §13)

1. **StartOS's own proxy:** the raw-TCP TLS termination (V1) and the SNI passthrough on 443 (V2).
2. **`Daemons.dynamic` behaviour at runtime:**
   - rotating the UI password must not restart Headscale;
   - a DNS change restarts `configtest` and `headscale` only.
3. **Mounts:** the `type: 'file'` read-only mount of `config.yaml` into Headplane, and subpath mounts created before first use.
4. **UI and lifecycle:**
   - action forms, masked results, tasks and translations;
   - the primary-URL picker showing public domains only;
   - backup and restore, uninstall and reinstall.
5. **Real Let's Encrypt staging,** through the operator's CNAME-delegated challenge zone (needs the operator's DNS). **Done in Stage 2,** after fixing F16, which only a real StartOS could reveal.
6. **ARM at runtime:** only the binary architecture was verified, on a package nobody has run.

## 5. Residual risks

- **Supply chain:** no upstream image is signed. Digest pins and the Docker Hub vs GHCR cross-check are the available controls.
- **API exposure:** `/api/v1` is reachable on the public control address (upstream behaviour); it needs an API key, and API keys are admin-equivalent. Short expiry and "Expire all API keys" mitigate.
- **Gate password over HTTP:** on plain-HTTP admin UI addresses it travels unencrypted (documented).
- **CI trust:** Start9 reusable workflows at `@master` (accepted, ADR 0010).
- **Disk-level access:** root-run action containers can read the whole volume, as intended for admin actions.

## 6. Readiness

Stages 1 to 3 passed on the production server (`docs/TEST-REPORT.md`): private use, the public wildcard certificate in production, and the server's own Tailscale service on Headscale. Still open: a backup and restore test on a dedicated target.
