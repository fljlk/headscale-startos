# PROGRESS — headscale-startos

Running log so a new session can resume. Newest first.

## Status: Phase 5 Stage 1 complete (private install on the server, all green) — next: decide uninstall/reinstall and backup tests, then Stage 2

### Phase 5 Stage 1 (2026-12-05)
- **Results:** `docs/TEST-REPORT.md`.
- **Installed on the server:** `0.29.8:0` from `187e6c7`, via CLI sideload with the user's approval.
- **Placeholder address:** a public domain `hs-stage1.example.com` with the Local Root CA (no LE, no DNS, no forward), so the service could start.
- **Confirmed on real StartOS:**
  - V1: Tailscale clients log in through StartOS TLS termination with raw TCP;
  - V4: non-root with narrow mounts;
  - V5: the picker offers public domains only;
  - `Daemons.dynamic`: a password rotation doesn't restart Headscale, while a setting change does;
  - the gate, the policy safety net, certificate status and the actions over the CLI.
- **F15 fixed:** DNS settings now refuse a base domain that clashes with the primary URL.
- **State on the server now:**
  - Headscale running with the placeholder domain;
  - test user `alice` with two offline test devices;
  - the admin UI gate password rotated.
- **Open:**
  - uninstall/reinstall (doubles as removing the placeholder);
  - backup/restore (needs a dedicated target);
  - Stage 2 prerequisites from the user: the label, the challenge-zone DNS provider and scoped token, the DNS records, the router forward.
- **CLI notes for actions:**
  - form actions: `get-input --format json` gives an `eventId`; then `run --event-id <id>` with the input JSON on stdin;
  - actions without a form: `null` on stdin;
  - results print as text.

### Phase 4 (2026-12-01 → 2026-12-05)
- **Full report:** `docs/REVIEW.md` (findings F1–F14, test results, verification items, what only StartOS can confirm, residual risks).
- **Fixed during Phase 4 (all committed and pushed):**
  - F1, renewal shell injection;
  - F2, credential env-file format;
  - F3, Headplane failing to start;
  - F4/F5, least-privilege mounts for lego, Headplane and Headscale;
  - F6, `Daemons.dynamic`, so only affected daemons restart;
  - F7, CAA record for the correct ACME account;
  - F8, certificate/key renewal race;
  - F9, i18n index stability;
  - F10, credentials erased when leaving wildcard mode;
  - F11/F12, docs and a dead setting.
- **Docker tests** (`test/docker/`, reproducible):
  - T1, StartOS-certificate mode: 3 Tailscale v1.104.7 clients log in; the same-user policy is enforced; no gRPC or metrics listener.
  - T2, wildcard mode: the same, through SNI passthrough; gRPC on loopback only.
  - T3, lego DNS-01 against Pebble.
  - T4, Headplane startup and API-key login.
  - T5, failure paths.
- **Unit tests:** 29 pass. CI is green.
- **Next, Phase 5 Stage 1:** private-only install on the production server. No DNS or router changes; the existing Tailscale service is untouched; a LAN Tailscale test client trusts the StartOS root CA. Each step needs the user's approval.

### Phase 3 (2026-12-01)
- **Commit metadata:** rewritten on the user's request so no AI vendor is named. History was re-signed and published with the user's approval. The rule is recorded in the user's global assistant instructions on this PC.
- **Key audit:** every git object was checked against every local private key. No private key material anywhere; the only hits are the public signing key documented in ENV.md.
- **Implementation:**
  - pure tested modules: config, validation, credentials (24 unit tests);
  - the integrated service: images, state, interfaces, main, 21 actions, init, `0.29.8:0`, generated i18n;
  - least-privilege mounts for lego and Headplane;
  - docs synced, CI `check:i18n`.
- **Resolved:**
  - V3: pins in `images/*.Dockerfile`, since a digest in `dockerTag` fails at pack.
  - V5: the primary-URL filter.
  - Part of V8: on local Docker, `configtest`, `serve`, `health` and the socket CLI work as UID 65532, and the JSON shapes match the code.
- **Lego:** pinned to v5.6.0 under the 14-day rule; fljlk/headscale-startos#1 tracks 5.8.x.
- **Commits:** the service is one commit because the hook type-checks the staged tree and the files are interdependent.

### Phase 2 (2026-12-01, user said "go")
- **Workspace:** `~/src` is now the packaging workspace (`start-cli s9pk init-workspace`, monorepo @ `f7f29e1f`). The repo lives at `~/src/headscale-startos`. The template at that commit is byte-identical to `start-sdk/v4.1.0`.
- **GitHub:** **private** repo `fljlk/headscale-startos`, base branch `master`. `next` was created by Start9's `Sync next` workflow (convention).
  - `Tag and Release` and `Release` are **disabled** here: they need Start9's registry and secrets. Their single run, triggered by the first push, failed harmlessly before tagging anything.
- **Commits:** the unmodified template is the first commit, followed by small, signed Conventional Commits:
  - lockfile;
  - hygiene files;
  - docs (RECON, DESIGN, ADRs, ENV, PROGRESS);
  - env scripts;
  - LICENSE (upstream BSD-3 verbatim) and manifest metadata;
  - README, instructions, UPDATING;
  - SECURITY, CONTRIBUTING, CHANGELOG;
  - lint and tests;
  - pre-commit;
  - CI with Dependabot;
  - upstream watch.
- **Redaction (ADR 0009):** the server name, LAN IP, Windows user, PC name and root-CA fingerprint are replaced by placeholders in tracked files. Originals are in `docs/private/originals/` (gitignored).
  - The untracked `.gitleaks.local.toml` blocks the operator domain, server name and LAN IP. It was tested: it catches a staged leak.
- **Tooling:**
  - `npm run check|lint|test|format:check`, where eslint extends the SDK base config;
  - `node --test` with type stripping (bitcoin-core pattern), with 4 repo-convention tests;
  - pre-commit (local hooks: gitleaks, tsc, eslint, tests).
- **CI:**
  - `ci.yml`: checks plus a full-history gitleaks scan with a checksum-verified binary; actions pinned by SHA (checkout v7.0.1 `3d3c42e5…`, setup-node v7.1.0 `949feb24…`). **Green.**
  - Dependabot (npm and Actions): no PRs needed.
  - `upstream-watch.yml` ran once by hand: success. It opened fljlk/headscale-startos#1 (lego 5.8.2; the lego pin is still to be chosen in Phase 3).
- **Build:** `make x86 arm` works in the new workspace. It is still the template's hello-world scaffold, so it is **not** to be sideloaded.
- **New fact:** **Headscale 0.29.8** was released on 2026-11-26. It is a patch fix needed for Tailscale clients v1.106 and newer. Target changed from 0.29.7 to **0.29.8**; digests are to be resolved in Phase 3.
- **Lesson:** gitleaks flagged two keyring checksums in `root-install.sh`. These were false positives, allowlisted inline. The commit had gone through because a pipe hid gitleaks' exit code; it was fixed by amending before any push. Hooks and CI now check the exit status properly.

### CHECKPOINT 2 decisions, round 2 (2026-12-01, user)
- **Admin UI: yes.** Headplane bundled, private, with a StartOS `proxy.auth` gate and API-key login (ADR 0011). Image `ghcr.io/tale/headplane:0.8.2` index `sha256:b053a0a6699d0a67be3f0d9bae8e7dbe35ed67ae8448412adcbad7ea49866faa`.
- **Upstream watch CI job: yes** (ADR 0012).
- **No local StartOS VM.** Testing is Docker-only on the PC (DESIGN §13 gate 3), then a **staged** production rollout: private-only first, using a LAN Tailscale client, then public, then switching the existing Tailscale service.
- Waiting for an explicit "go" to start Phase 2.

### CHECKPOINT 2 review (2026-12-01, user)
- User asked about:
  - a web UI → Headplane proposal, DESIGN §13b; decision pending;
  - how updates work → DESIGN §13b;
  - a reverse proxy for 443 → StartOS itself SNI-routes all public names on 443, mode B included (source-confirmed).
- **User will NOT take a production backup.** Every test that can run locally must run locally first (Docker, plus a local StartOS VM under QEMU/KVM in WSL2) before anything touches <server>. DESIGN §13 updated; V9 added.

### Phase 1 (2026-12-01)
- User decision: the package defaults to the StartOS certificate (mode A), with an opt-in wildcard via DNS-01 (mode B). The user's own server uses mode B, hardened: CNAME-delegated challenge zone with a scoped token, plus CAA `issuewild` `accounturi`.
- Written:
  - `docs/DESIGN.md`
  - `docs/adr/0001`–`0010` + index
  - `docs/private/OPERATOR.md` (gitignored; holds the operator's domain, DNS host and Phase 5 checklist)
- The personal domain was removed from tracked docs (ADR 0009); `.gitignore` covers `docs/private/`. Before going public, also review ENV.md: it names the server hostname, LAN IP and root-CA fingerprint.
- Verified while designing:
  - Headscale loads its TLS certificate only at startup (`app.go:1119`). SIGHUP reloads the policy only.
  - Headscale's gRPC starts only when TLS is on (`app.go:805`).
  - lego image is Alpine and has a shell; `lego run` both issues and renews; lego follows CNAMEs by default.
  - SDK: `.const()` re-runs main; `exec.user`; mount `idmap`; backups stop the service; masked action results; `setupPrimaryUrl` with `fallback: false` plus a critical task.
  - Let's Encrypt DNS-PERSIST-01: production support not confirmed → deferred.
- Open verification items V1–V8 are in DESIGN §14.

### CHECKPOINT 1 answers, round 2 (2026-12-01, user)
- Q1: **router port forward** of 443. The user **has NAT loopback**, so the server's own Tailscale can reach Headscale through its public name.
- Q5 (riscv64): **skip** (user: "Ok").
- Q2: user asked which option gives the best security and confidentiality. Analysis is in RECON §8 Q2. Verified: StartOS supports TLS passthrough (SNI-routed; the container is its own ACME client); lego has a Vercel provider; Vercel tokens have account, team or project scope, with no DNS-only scope found; Let's Encrypt enforces CAA `accounturi`/`validationmethods`.

### CHECKPOINT 1 answers (2026-11-25, user)
- Q2: `<operator-domain>` DNS is at **Vercel**; the package must stay **generic** (no provider- or domain-specific code).
- Q4: extra dev tooling **approved**.
- Q1: user unsure, so I explained it. Read-only server check: router is the only gateway; public WAN IPv4, CGNAT unlikely; nothing exposed publicly; LE ACME already configured. See RECON §8.
- Q5: user asked my opinion → recommended skipping riscv64.
- Q6: blank → **no contact**.

### Phase 0 (2026-11-25)
- `docs/RECON.md` written. No existing Headscale package. Target Headscale **v0.29.7** (digests in RECON §1), SDK **4.1.0**,
  template = monorepo `projects/start-sdk/docs/package-template` @ `start-sdk/v4.1.0` (not hello-world-startos, which is on SDK 3.0.3).
- User decisions during Phase 0:
  - **CI uses the Start9 reusable workflows `@master`, like other packages.** This is an accepted exception to hard rule 4; everything else stays pinned.
  - **End test:** sideload on <server> and connect its Tailscale service to our Headscale, with thorough pre-sideload checks so the server can't crash.
  - **Security defaults:** correct the weak upstream/convention defaults in our package and list them. The list is RECON §6b (S1–S14), to be finalized in DESIGN.
- Scratch material (outside the repo): `~/src/_smoke/` holds the workspace + monorepo clone, the `st-sdk-4.1.0` worktree, `refs/` (4 wrappers),
  and `sdk41-audit/`. The Headscale v0.29.7 clone is in WSL at `/tmp/hsresearch/hs`.

### Done
- 2026-11-25 — **Steps 6 and 7 done → ⛔ CHECKPOINT 0 reached (waiting for the user's "go").**
  - Template smoke build: `hello-world-startos` @ `333f135f`, built with `make x86 arm` in the scratch workspace `~/src/_smoke`; both `.s9pk` files built and inspected. Not sideloaded.
  - Docker Desktop was factory-reset after the stale-socket crash loop; arm64 binfmt re-registered with the pinned image.
  - `docs/ENV.md` is finished: verified versions table, rebuild procedure, smoke-test evidence. `scripts/env/` holds all 4 setup scripts.
  - **Open questions carried into Phase 0 (RECON):** the template uses start-sdk 3.0.3 but 4.1.0 is the latest (which to target?);
    start-cli 2.8.0 standalone vs 3.0.0 on the OS; the template's CI uses an unpinned reusable workflow; the start-sdk 3.0.3 dependency tree has 2 high npm advisories.
- 2026-11-25 — **Step 5 done (read-only, nothing changed on the server).** StartOS **0.4.2.1**, x86_64. Root CA pinned per command
  (`--root-ca ~/.config/startos/<server>-root-ca.crt`), not trusted system-wide. The user logged in with `start-cli auth login`;
  `server device-info`, `server time` and `package list` work. Details in `docs/ENV.md` §Target server.
  - **Input for DESIGN/threat model:** the server runs **42 services**, far more than the 4 named in the mission. They include money-holding ones
    (bitcoind, lnd, ride-the-lightning, monerod, robosats, bisq2-node) and secrets-holding ones (vaultwarden, nextcloud, gitea/forgejo,
    home-assistant, n8n), plus tailscale 1.104.7, tor and i2pd. That raises the stakes of Phase 5. Plan a full StartOS backup before any sideload.
  - Open question for RECON: the on-server CLI reports `start-cli 3.0.0` (built into the OS), while the newest standalone start-cli is 2.8.0.
  - `~/.startos/id.key.pem` (start-cli developer identity key) was created on first use. It is a secret: keep it out of git and back it up.
  **Next: step 6** (template smoke build, both arches, **no sideload**), then finish ENV.md → ⛔ CHECKPOINT 0.
- 2026-11-25 — **Step 4 done** (user ran `~/setup/step4-github.sh`; verified afterwards):
  - gh is logged in as **`fljlk`** with the SSH protocol and the minimum scopes `repo, read:org, gist`. The token expires and gh refreshes it; it is stored in `~/.config/gh/hosts.yml` (mode 600).
  - Two new ed25519 keys: auth `SHA256:0eUcG2qk…Bpdo` and signing `SHA256:UuHgoT35…uaII`. Both are added on GitHub, and `ssh -T git@github.com` works.
  - github.com host keys come from `gh api meta`, with `StrictHostKeyChecking yes`. The keys are loaded in the systemd user ssh-agent (`/run/user/1000/openssh_agent`, set in `~/.profile`). Re-run `ssh-add` after each WSL restart.
  - git identity is `36533657+fljlk@users.noreply.github.com`, with `commit.gpgsign` and `tag.gpgsign` on (`gpg.format ssh`). A test commit shows a Good signature.
  - `git init` is deliberately deferred to Phase 2, so the template import is the first commit.
  **Next: step 5** (server reachability + read-only `start-cli` login).
- 2026-11-25 — **Step 3 done.** The user ran `scripts/env/root-install.sh` (as root) and `scripts/env/user-install.sh`.
  The organisation's managed policy blocks downloads from the development session, so the user runs any step that downloads.
  Verified from the Windows side: gh 2.105.0, start-cli 2.8.0, Node 22.23.5 (pinned exactly in `.nvmrc`), nvm v0.41.0, gitleaks 8.30.1,
  pre-commit 4.5.1, jq, make, build-essential, unzip, squashfs-tools. Keys and checksums are in `docs/ENV.md` §Toolchain.
  **Next: step 4** (`gh auth login` in the browser, SSH signing key, `git init`).
- 2026-11-25 — **Step 1 done and verified in a fresh WSL session:** docker group present, `getent hosts <server>.local` → <server-lan-ip>,
  `generateHosts=false`, 8 CPUs / 12 GB.
- 2026-11-25 — **Step 3, part 1:** `git config --global core.autocrlf false` and `init.defaultBranch main`; `.gitattributes` (LF) and `.nvmrc` (`22`) added.
  Not yet a git repo (`git init` comes with step 4). Start9 toolchain facts recorded in `docs/ENV.md` §Start9.
  **Not done (blocked):** nvm/Node, gh, start-cli, jq, make, pre-commit, gitleaks. `sudo` and downloading installer scripts were both denied by the permission classifier.
- 2026-11-25 — **Step 2 (Docker, buildx, QEMU, multi-arch test build) done, from the WSL session.** Docker Desktop 29.5.3 + buildx v0.34.1-desktop.1,
  containerd image store, arm64 binfmt present, test build for linux/amd64 and linux/arm64 passes. Details and gotchas in `docs/ENV.md` §Docker.
  Docker commands from this session must go through `wsl.exe -d Ubuntu -- docker ...` until the session is restarted (docker group not yet in this process).
- 2026-11-25 — Host inspection from a Windows-native session (read-only). Findings in `docs/ENV.md` §Host.
  Per the mission rules, the work continues from a session launched **inside WSL** in `~/src/headscale-startos`.

### Next (Phase P checklist)
1. Apply the user's choices (pending, see Blockers): `.wslconfig`, Docker variant, the fix for reaching the server.
2. Docker + buildx + QEMU binfmt, then a multi-arch test build (linux/amd64 + linux/arm64).
3. Inside WSL: git (`core.autocrlf=false`, `.gitattributes` LF), nvm + Node pinned to the Start SDK's required version (`.nvmrc`),
   gh (official apt repo), start-cli and SDK tooling (official Start9 source), jq, make, pre-commit, gitleaks.
   Verify in the current Start9 docs that the packaging tooling is Linux-oriented.
4. `gh auth login` (browser, minimal scopes), new SSH signing key, give the public keys to the user. No tokens in the repo or in history.
5. Server reachability + read-only `start-cli` login → record the StartOS version.
6. Smoke test: build the official template `.s9pk` for both arches. Do **not** sideload.
7. Finish `docs/ENV.md` (version table + rebuild procedure) → ⛔ CHECKPOINT 0.

### Decisions at CHECKPOINT 0 (2026-11-25, user said "go")
- **SDK:** target `@start9labs/start-sdk` **4.1.0** (not the template's 3.0.3).
- **start-cli version mismatch** (standalone 2.8.0 vs 3.0.0 on the OS): user doesn't mind; not tracked further.
- **npm advisories:** user asked "fix them?". Plan: re-audit on SDK 4.1.0 during RECON, then propose a fix per finding.
- **CI:** "do like them and like other popular packages", i.e. follow the Start9 / popular-wrapper CI conventions (reusable
  `Start9Labs/start-technologies` workflows). Proposal to confirm at CHECKPOINT 1: keep the convention, but reference the reusable workflow
  by commit SHA (hard rule 4) and let Dependabot/Renovate bump it.
- **Production server:** no funds held in the money-related services (user). A full StartOS backup before sideloading is still planned.
- Backup of `~/.startos/id.key.pem` off the PC: **done** (user).
- Phase 0 started 2026-11-25.

### Decisions (2026-11-25, user)
- **Docker:** Docker Desktop with WSL integration for Ubuntu (not Engine-in-WSL). The user enables the integration in the GUI.
  Still to verify from WSL: buildx is present, QEMU/binfmt covers arm64, the multi-arch test build passes. Record the Desktop version in ENV.md.
- **Networking:** keep NAT (no mirrored mode). Add `<server-lan-ip> <server>.local` to WSL `/etc/hosts`,
  with `[network] generateHosts=false` in `/etc/wsl.conf`. Depends on a DHCP reservation for the server (the user sets it on the router).

### Blockers / waiting on the user
- `.wslconfig`: **rewritten cleanly** (2026-11-25, user-approved; old file kept as `.wslconfig.bak-20261125`). Needs a `wsl --shutdown` to be re-read and to give the WSL session the docker group.
- DHCP reservation for <server-lan-ip>: **confirmed by the user** (2026-11-25).
- WSL name resolution: user approved editing `/etc/wsl.conf` and `/etc/hosts`, but the `sudo` call was blocked by the permission classifier. The user runs it as root via `wsl -u root` (command given in chat).
  Pending: `[network] generateHosts=false` in `/etc/wsl.conf` + `<server-lan-ip> <server>.local` in `/etc/hosts`. Verify with `getent hosts <server>.local`.
- Confirm the DHCP reservation for <server-lan-ip>.
- An attempt to probe the server by IP from WSL (`ping` + `curl -k`) was blocked by the permission classifier. Redo it in the WSL session with the user's approval, and **without `-k`** (trust the StartOS root CA instead).

## Standing constraints (from the user, apply to all phases)
- **Never `wsl --shutdown` / restart WSL while Docker Desktop is running.** Quit Docker Desktop first (tray → Quit), restart it afterwards,
  and wait for `docker version` to show a Server. On 2026-11-25 a `wsl --shutdown` with Docker running left stale AF_UNIX sockets
  (`%LOCALAPPDATA%\Docker\run\dockerInference`, `%LOCALAPPDATA%\docker-secrets-engine\engine.sock`) that Windows cannot delete.
  Docker Desktop then crash-looped, and the user had to factory-reset it.
- **Every command handed to the user must be PowerShell** (they work from Windows). For Linux-side commands, wrap them as
  `wsl -d Ubuntu -- bash -lc '...'` or `wsl -d Ubuntu --cd /home/<user>/src/headscale-startos -- ...`. Tag code blocks `powershell`.
  (Commands run directly inside WSL are unaffected.)
- Mission: production-quality StartOS package for Headscale → private repo `fljlk/headscale-startos` (GitHub user confirmed via `gh auth status`),
  later proposed to Start9-Community. Stop at every ⛔ CHECKPOINT and wait for an explicit "go".
- `<server>.local` is the **production** box (Vaultwarden, Filebrowser Quantum, Tailscale, llama.cpp).
  No sideloading or changes to its network/domain/Tailscale/other services without explicit approval.
- Verify, don't recall; cite sources. Pin everything (digests per arch, exact npm versions + lockfile, Actions by SHA).
  No secrets in git, logs or outputs. Small Conventional Commits. Ask when something is ambiguous.
- **Domain / exposure (input for Phase 1 DESIGN):** the user owns `<operator-domain>` but wants minimal public exposure (anti-scraping).
  - Publish a single subdomain, used only for Headscale, and nothing else.
  - Choose a certificate strategy that limits hostname leakage via Certificate Transparency, e.g. a wildcard `*.<operator-domain>` via ACME DNS-01,
    so the CT logs only show `*.<operator-domain>`, not `<label>.<operator-domain>`.
  - DESIGN.md must present the trade-offs. Points to cover: wildcard key blast radius; whether StartOS can use an externally obtained/DNS-01 cert
    for a public domain or only its own ACME (HTTP-01/TLS-ALPN-01 → hostname in CT); DNS API token storage/scope;
    the hostname still leaks via DNS (passive DNS, zone enumeration if no NSEC3/DNSSEC care) and via clients; use a non-obvious label;
    renewal automation.
