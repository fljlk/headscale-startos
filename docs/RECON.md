# RECON: Phase 0 reconnaissance (2026-11-25)

Read-only. Nothing was posted, opened or sent, and nobody was contacted. Third-party agent instruction files met along the way were treated as data.
Facts carry their source. Lines marked **[inference]** are my reading, not a documented statement.

## 0. Verdict

**No Headscale StartOS package exists or is in progress. We proceed** (§2). The community Tailscale wrapper already supports a custom login server, so StartOS has a ready-made client for this package.

## 1. Versions to target

| Item | Target | Source |
|---|---|---|
| Headscale | **v0.29.7** (2026-10-30, latest stable; no newer prerelease) | `gh release list -R juanfont/headscale`; tag commit `c9cf210b8bc84d13177e18b91f555788a44b47b6` |
| Image | `headscale/headscale:0.29.7` (same index on `ghcr.io/juanfont/headscale`) | `docker buildx imagetools inspect` |
| ├ index | `sha256:11f81665e842809db9fe3006a38c56a66e968baa5abd4bac498e86445572b970` | 〃 |
| ├ linux/amd64 | `sha256:4f36e125a41713eedc98a7baa5ab6849fd8c4f769281d832997eb2e59d7ace37` | 〃 |
| └ linux/arm64 | `sha256:8f64e19972c001efa48be48a9d81a2f86c4f239767ee3ffd50de119b01fe96f1` | 〃 |
| Start SDK | **@start9labs/start-sdk 4.1.0** (user decision, CHECKPOINT 0) | npm; tag `start-sdk/v4.1.0` in `Start9Labs/start-technologies` (`727b6c6f`) |
| Package template | `projects/start-sdk/docs/package-template` at `start-sdk/v4.1.0`, scaffolded with `start-cli s9pk init-package`. **Not** `Start9Labs/hello-world-startos`, which is still on SDK 3.0.3. | monorepo; `new-package-checklist.md` |
| StartOS (min / test box) | 4.1.0 requires StartOS **≥ 0.4.2**; the test box runs 0.4.2.1 | SDK 4.1.0 release notes; ENV.md |
| Package version | `0.29.7:0`, git tag `v0.29.7_0` | `versions.md` (ExVer + tag conventions) |
| Architectures | `x86_64`, `aarch64` (`ARCHES := x86 arm`). Upstream ships no riscv64 image. | upstream `.goreleaser.yml`; reference Makefiles |
| Tailscale clients | ≥ v1.80.0 supported; **≥ v1.104.4 recommended** (0.29.6/0.29.7 are security releases) | Headscale CHANGELOG, `docs/about/clients.md` |

## 2. Existing or in-progress work

- **GitHub:** no repo matching headscale+startos/embassy/wrapper. Start9-Community (121 repos) and Start9Labs (165 repos) contain none; the 18 forks of `hello-world-startos` are unrelated. `gh search issues headscale` returns 0 for both orgs. The only Start9 mention is a comparison table in the StartTunnel docs (`projects/start-tunnel/docs/src/architecture.md`).
- **Forum:** one thread, https://community.start9.com/t/5395 (Aug 2026). A user (not staff) says his Tailscale fork `sudocarlos/tailscale-startos` supports a custom control server. There are no requests for a Headscale server package and no staff statement.
- **Registries** (`start-cli registry package index`): no "headscale" in registry.start9.com (100), community-registry (120), community-beta-registry (126), registry.testnet4.info or start9.mempool.guide.
- **Client side:** `Start9-Community/tailscale-startos` 1.104.7:1 (SDK 4.1.0, BSD-3) takes an optional `loginServer` on its Sign In actions and passes `--login-server=<url>`. Its regex also accepts `http://`. It passes auth keys via a 0600 file, never on the command line.

## 3. StartOS 0.4.2 / SDK 4.1.0 packaging facts

Sources: `projects/start-sdk/docs/src/*.md` and `projects/start-os/docs/src/*.md` at `start-sdk/v4.1.0`, which are the sources of docs.start9.com/packaging and /start-os.

**Workflow and layout**
- Packages build only inside a *workspace*, created with `start-cli s9pk init-workspace`, which clones the monorepo.
- `start-cli s9pk init-package "<Name>"` scaffolds the template: `startos/{manifest,main,interfaces,backups,dependencies,actions,fileModels,init,versions,i18n}`, `Makefile` (a one-line include of `s9pk.mk`), `README.md`, `instructions.md`, `UPDATING.md`, `AGENTS.md`, `icon.svg`, `LICENSE`, and 5 CI workflows.
- The package-template `package.json` pins `"@start9labs/start-sdk": "4.1.0"` with the `overrides` self-reference.
- The template has no lockfile, and no package in the 4.1.0 tree has install scripts.

**Interfaces and TLS** (`interfaces.md`)
- The package declares bindings; the **user** decides where each is reachable. Public domains are added per binding by the user. A package must never claim it "is published to the internet".
- `bindPort(port, { protocol: 'http' })` with the default `addSsl`: StartOS terminates TLS and proxies plain HTTP, adding `X-Forwarded-*` headers. Default ALPN is `http/1.1`.
- `protocol: null` + `addSsl`: TLS termination with **raw TCP** forwarding (no HTTP parsing). The certificate is still StartOS's, including ACME.
- `protocol: null` + `secure: {ssl: true}` + `addSsl: null`: **passthrough**. The container's own certificate reaches the client. StartOS still routes by SNI and refuses names not enabled on the binding. The container is then its own ACME client.
- **ACME:** StartOS obtains and renews Let's Encrypt certificates per domain name. The CA "connects on port 443 regardless of which port the address itself is served on" (cli-reference `net acme check-challenge`; `clearnet.md`). Only Let's Encrypt (prod/staging) or a custom ACME URL can be configured (`authorities.md`). **Nothing documents DNS-01 or wildcard certificates** → a StartOS-issued certificate names the exact host, so the hostname appears in Certificate Transparency logs. **[inference from the docs; not tested]**
- Over StartTunnel, StartOS claims 443 for the domain automatically. On a home router, the user forwards 443 (`clearnet.md`).

**Getting our own public URL**
- `sdk.setupPrimaryUrl({ id, hostId, interfaceId, get, set, … })` provides a "Set Primary URL" action.
- `bestUsable(effects).const()` returns the URL for `setupMain`. Option `ssl: true` limits it to TLS addresses; `fallback: false` returns `null` unless the user chose an address. Pair that with a **critical** task and refuse to start on `null` (`recipe-primary-url.md`, `interfaces.md#choosing-a-primary-url`).
- An alternative is `sdk.host.getOwn(..., selector)` filtered to `visibility: 'public', kind: 'domain'`, with `ssl` (the Nextcloud pattern).

**Images** (`manifest.md`)
- `source.dockerTag` (registry), `dockerBuild` (Dockerfile) or `ociLayout` (local OCI dir/tar; it verifies digests, and `reference` can be a digest).
- Whether `dockerTag` accepts `name@sha256:…` is **not documented → to test in Phase 3**. The fallback is an `ociLayout` built from a digest-pinned pull.

**Versions** (`versions.md`)
- ExVer `<upstream>:<revision>`; tags `v<upstream>_<rev>`, pushed one by one.
- Migrations are `up`/`down`, with `down: IMPOSSIBLE` for the first version. They are "only for data not migrated by the upstream service itself".
- `setupOnInit(kind)` runs with `kind` = `install` | `update` | `restore` | null.

**Publishing** (`publishing.md`)
- Email **submissions@start9.com** with a link to the public repo. Start9 **forks it into Start9-Community**, reviews it by PR on the fork, and **the fork becomes upstream**.
- Each merge auto-publishes to community-beta. Promotion to the production community registry happens on the developer's go-ahead.
- Pre-publish checklist: current SDK; tag convention; `tsc`, tests and pack green; README without version numbers matching the code; tested end-to-end on StartOS, including uninstall/reinstall and backup/restore.
- Review criteria: "correctness, conformance, docs, localization, CI".
- LICENSE must be the **upstream's license**, matching the manifest `license` field (`project-structure.md`) → **BSD-3-Clause**.

## 4. Reference wrappers (tailscale, bitcoin-core, vaultwarden, nextcloud; all SDK 4.1.0)

**Conventions to copy** (Start9 convention, not my invention)
- The layout above.
- The README skeleton: TOC · Image and Container Runtime · Volume and Data Layout · File Models · Dependencies · Network Access and Interfaces · Installation and First-Run Flow · Actions · Tasks · Health Checks · Backups and Restore · Limitations and Differences · Quick Reference for AI Consumers (YAML). End-user docs go in `instructions.md`.
- Makefile `ARCHES := x86 arm`, the SDK's prettier config and tsconfig.
- zod `looseObject` file models with `.catch()` defaults, plus `store.json` for package state.
- Secrets shown once and masked, with only hashes kept or the value deleted after display (Vaultwarden, Nextcloud). Secrets reach CLIs through 0600 files, not argv (Tailscale).
- Actions run CLIs in `sdk.SubContainer.withTemp` against a socket on the volume (Tailscale).
- Map `.const()` selectors down to plain data, to avoid restart loops (Nextcloud's comment).
- A "needs setup" state is a health **success with a message**, not a failure (Tailscale).
- CI: 5 workflows calling `Start9Labs/start-technologies/.github/workflows/*.yml`, with `permissions: {}` at the top and least privilege per job.
- Releases: tag `v<ver>_<rev>`, assets `<id>_<arch>.s9pk`, body with "What's Changed" plus a `## SHA256 Hashes` block.

**Where they fall short of our hard rules**
- Reusable workflows are referenced at **`@master`**, and they in turn use Start9 composite actions `@master` and third-party actions by tag (`actions/checkout@v6`, `softprops/action-gh-release@v3`), while receiving `DEV_KEY` and the S3 secrets.
- **No image digest pins anywhere.**
- No Dependabot or Renovate, and no pre-commit. Only tsc and prettier; tests in 1 of 4 repos (bitcoin-core: `node --test`).
- Manifest `license` doesn't match the LICENSE file in 2 of 4.

## 5. Headscale v0.29.7 facts

Source: tag `v0.29.7`; R = `https://raw.githubusercontent.com/juanfont/headscale/v0.29.7/`, B = `https://github.com/juanfont/headscale/blob/v0.29.7/`.

**Upgrades**
- One minor version at a time (`0.27 → 0.28 → 0.29`), always the latest patch. Since 0.29 this is **enforced in code** (B/hscontrol/db/versioncheck.go); a database with no stored version passes.
- Back up `db.sqlite` + `-wal` + `-shm` before upgrading (R/docs/setup/upgrade.md, CHANGELOG 0.27).
- 0.29 removed `randomize_client_port` (setting it is now fatal) and `oidc.expiry`, and renamed the ephemeral timeout to `node.ephemeral.inactivity_timeout` (must be > 65s).
- In 0.29, `*` in policies means the tailnet ranges only, and MagicDNS name suffixes became `-1`, `-2`, …
- In 0.28, preauth keys are stored bcrypt-hashed (`hskey-auth-…`), the preauthkey CLI became ID-based, and `nodes move` was removed.

**Config** (R/config-example.yaml + B/hscontrol/types/config.go)
- File `/etc/headscale/config.yaml`; any key can also be set with a `HEADSCALE_*` env var.
- `server_url` must be `http(s)://…`.
- `listen_addr` (example `127.0.0.1:8080`).
- `metrics_listen_addr` (`127.0.0.1:9090`; serves `/metrics` and `/debug`; empty = disabled).
- `grpc_listen_addr` (default `:50443`), `grpc_allow_insecure: false`.
- `trusted_proxies: []` (new in 0.29; `0.0.0.0/0` is rejected).
- `noise.private_key_path` (required; auto-generated).
- `prefixes` v4 `100.64.0.0/10`, v6 `fd7a:115c:a1e0::/48`.
- `derp.server.enabled: false`; `derp.urls: [https://controlplane.tailscale.com/derpmap/default]`; `derp.auto_update_enabled: true`.
- `database.type: sqlite`, `sqlite.path: /var/lib/headscale/db.sqlite`, WAL on. Postgres is "legacy / maintenance mode".
- `tls_*` and `acme_*` (Headscale's own ACME supports only HTTP-01 / TLS-ALPN-01, no DNS-01).
- `policy.mode: file|database`, `policy.path`.
- `dns.magic_dns: true`; `dns.base_domain` is required when MagicDNS is on, and must **not equal or be a suffix of `server_url`'s host** (`hs.example.com` + `example.com` is rejected).
- `override_local_dns: true` requires a non-empty `nameservers.global`.
- `extra_records` or `extra_records_path` (mutually exclusive; the path is watched with fsnotify and hot-reloaded).
- `unix_socket: /var/run/headscale/headscale.sock`, `unix_socket_permission: "0770"`.
- `node.expiry: 0`, `taildrop.enabled: true`, `logtail.enabled: false`, `disable_check_updates: false`.

**Container**
- Built with ko on `gcr.io/distroless/base-debian13`, entrypoint `/ko-app/headscale` with no CMD (pass `serve`). Runs as **UID 0**. No shell (the `-debug` variant adds busybox).
- Upstream "doesn't officially support" Docker deployments; the container page is community-maintained.
- **Provenance:** no cosign signatures, no SLSA/BuildKit provenance or SBOM, no GitHub attestations. `checksums.txt` for binaries is unsigned. What we can do: pin digests and check that Docker Hub and GHCR serve the same index. Optionally rebuild from the tag with ko and compare; reproducibility is unverified.

**Reverse proxy and TLS** (R/docs/ref/integration/reverse-proxy.md, R/docs/ref/tls.md)
- The control protocol upgrades HTTP with **`Upgrade: tailscale-control-protocol`** on `/ts2021` (POST, and GET since 0.29.2). The proxy must pass arbitrary upgrades, so HTTP/1.1 is required.
- Clients assume **HTTPS on 443**; other ports are "possible but" discouraged.
- The certificate must carry the full chain, or the Android client rejects it.
- gRPC must not be proxied, and STUN udp/3478 must be direct.

**Policy** (R/docs/ref/policy.md)
- HuJSON format; grants are recommended over ACLs.
- **No policy, or a policy without acls/grants, = allow all.** `{"grants": []}` = deny all.
- An invalid policy at startup → Headscale refuses to start. On reload (SIGHUP, file mode) an invalid policy is logged and the old one kept.
- `headscale policy get | set -f | check -f`; `set` works only in database mode.

**CLI** (via the unix socket by default)
- `users create|list|destroy|rename`.
- `preauthkeys create [-u <user ID>] [--reusable] [--ephemeral] [-e 1h] [--tags …]`, `list`, `expire -i`, `delete -i`.
- `nodes list|expire|rename|delete|tag|list-routes|approve-routes -i <id> -r <cidrs>`.
- `auth register|approve|reject --auth-id`, `health`, `configtest`.
- Output formats `-o json|json-line|yaml`.

**Health and debug**
- `GET /health` on `listen_addr` checks the DB and returns `{"status":"pass"}`. `/version` also exists.
- `/metrics` is unauthenticated. `/debug/*` is limited to loopback or Tailscale IPs; `/debug/statsviz` also allows RFC1918 → **keep `metrics_listen_addr` on loopback or disabled**.

**DERP:** Tailscale's public map is the default. Embedded DERP needs public tcp/443 and udp/3478.

**State to back up:**
- `db.sqlite` (+`-wal`/`-shm`)
- `noise_private.key`: losing it forces every node to re-register **[inference: the Noise key is the server identity clients pin]**
- `derp_server_private.key` (if DERP is ever enabled)
- the policy and extra-records files
- the config

**License:** BSD-3-Clause.

## 6. Preliminary implications for DESIGN (not decisions; for CHECKPOINT 2)

1. **Interface binding.** Plain `protocol: 'http'` proxying may not pass `Upgrade: tailscale-control-protocol`. Leading candidate: `protocol: null` + `addSsl` with ALPN `http/1.1`. StartOS terminates TLS with its own ACME certificate and forwards raw TCP to `listen_addr`. Validate the upgrade path in Phase 4.
2. **server_url** comes from `setupPrimaryUrl` with `ssl: true`, `fallback: false` and a public-domain filter. A **critical task** blocks start until a public HTTPS domain is chosen, and a health message explains why. The `base_domain` collision rule must be validated against it.
3. **CT and the domain** (user requirement):
   - **(a)** StartOS-managed LE certificate. Simplest and the Start9 convention, but the exact hostname lands in CT. A non-obvious label limits it.
   - **(b)** TLS passthrough, with the package obtaining a **wildcard `*.<operator-domain>` via DNS-01**. CT shows only the wildcard. Costs: a DNS-provider API token stored in the package, our own renewal, and a wildcard private key on the box. Unconventional, so review friction is likely.
   - Either way the hostname still leaks through public DNS and passive-DNS datasets, plus the plaintext TLS SNI. StartOS's SNI routing does hide the service from IP-only scanners.
4. **Exposure:** only the client HTTPS port is exported. gRPC is bound to loopback or disabled (no API keys created). Metrics are disabled or on loopback. No admin UI.
5. **Policy default:** upstream's default is **allow-all**. The package should seed an explicit policy rather than leave none (exact default to decide in DESIGN).
6. **Image:** official image pinned per-arch by digest (if `dockerTag@digest` works, else `ociLayout`), with a Docker Hub vs GHCR cross-check in CI. Running as non-root needs testing (the volume must be owned by the UID).
7. **Upgrades:** the package must never skip a Headscale minor. Encode this in the version graph and in the UPDATING.md process, plus a pre-upgrade backup recommendation.
8. **CI:** convention vs hard rule 4 conflict (see Q3).

## 6b. Security defaults this package will correct (proposal; to be finalized in DESIGN, documented in README + SECURITY.md)

Every item below is a place where upstream's default, or the reference wrappers' convention, is weaker than what we will ship.

| # | Upstream / convention default | Our package |
|---|---|---|
| S1 | No policy = **allow-all** between all nodes | Seed an explicit HuJSON policy on install (no silent allow-all). Editing it is an action; it is validated with `policy check` before being applied. |
| S2 | `grpc_listen_addr: :50443` (all interfaces) | Bind to `127.0.0.1` or leave unused. Never exported; no API keys created. Admin happens only over the unix socket. |
| S3 | `metrics_listen_addr: 127.0.0.1:9090`, where `/debug/statsviz` admits RFC1918 | Disabled (`""`) |
| S4 | `disable_check_updates: false` (contacts GitHub) | `true`: updates arrive through StartOS |
| S5 | `server_url` may be `http://` or any host. The Tailscale wrapper accepts `http://` login servers. | Must be a **public `https://` domain on 443**. A critical task blocks start otherwise. The `base_domain` collision is checked before start (`configtest`). |
| S6 | Preauth keys: CLI defaults; many guides use `--reusable` with long expiry | Defaults: non-reusable, expiry 1 h (user can change). The key is shown **once**, masked, never logged and never stored by the package. |
| S7 | Image pinned by tag (all reference wrappers) | Pinned **by digest per arch**; CI checks Docker Hub and GHCR serve the same index |
| S8 | Image runs as **UID 0** | Run as non-root if StartOS volume ownership allows it (test in Phase 3/4); otherwise document as a limitation |
| S9 | Embedded DERP off (fine), but enabling it opens udp/3478 + tcp/443 publicly | Stays off in v1; documented as an option for later |
| S10 | Upgrades may jump minor versions in naive wrappers | The version graph and `UPDATING.md` never skip a Headscale minor; pre-upgrade backup recommended in the release notes |
| S11 | Manifest `license` ≠ LICENSE file (2 of 4 references) | Both say BSD-3-Clause |
| S12 | No secret scanning, no dependency bot (references) | gitleaks pre-commit + CI, Dependabot (npm + Actions) |
| S13 | `dns.nameservers.global` = Cloudflare, `override_local_dns: true` | **Decide in DESIGN.** Keep upstream's default but make it configurable via an action, or choose another resolver. It is a privacy choice, not a vulnerability. |
| S14 | `node.expiry: 0` (node keys never expire) | **Decide in DESIGN.** Keep 0 (matches upstream and avoids surprise re-logins) or offer an expiry setting |

Accepted deviation from hard rule 4 (user decision, 2026-11-25): CI calls `Start9Labs/start-technologies` reusable workflows **`@master`**, like every reference package, not by SHA. Everything else stays pinned.

## 7. Risks

- **Proxy compatibility (high).** StartOS's TLS termination with Headscale's custom HTTP upgrade is untested. If both termination modes fail, passthrough with Headscale's own TLS is the fallback.
- **Port 443 requirement.** Let's Encrypt validation and Tailscale clients both want 443 on the public domain, which constrains the user's router or StartTunnel setup.
- **Supply chain.** No upstream signing or provenance, so digest pins and a cross-registry check are the ceiling short of rebuilding from source.
- **Upstream support.** Docker deployments are "not officially supported" upstream, and the image runs as root.
- **Community review.** Deviating from the Start9 template (CI pinning, digests, extra tooling, possibly passthrough TLS) may draw review comments, and once forked, Start9 owns the upstream.
- **Policy shift risk.** Start9 sells StartTunnel; its stance on a Headscale package is unknown.

## 8. Open questions for the user (CHECKPOINT 1)

- **Q1. Reachability: still open (user asked for an explanation, 2026-11-25).** It only shapes the end test; the package itself works either way.
  Read-only findings on <server> (`start-cli net gateway list`, `net forward dump-table`, `db dump`):
  - The only Internet gateway is the home router (Ethernet). The WAN IP StartOS reports is a public IPv4 outside `100.64.0.0/10`, so CGNAT is unlikely. This is not proven: the router's own WAN IP was not checked. The IP itself is deliberately not recorded in this repo.
  - No interface is exposed publicly today: every forward has `public: {}`.
  - The Let's Encrypt ACME provider is already configured.
  - Options (StartOS docs `public-access.md`, `cgnat.md`, `gateways.md` in `projects/start-os/docs/src`):
    - Router port forward of 443. Free, but the DNS record publishes the home IP.
    - A StartTunnel gateway: a self-hosted VPS with a public IP. It hides the home IP, at the cost of a VPS.
  - Design risk to test: the server's own Tailscale service reaching Headscale through its public name needs NAT loopback (hairpin) on the router, or an internal path.
- **Q2. CT strategy: provider known, choice open.** `<operator-domain>` DNS is hosted at **Vercel**. The package must stay **generic** (user, 2026-11-25): nothing provider- or domain-specific. Options:
  - (a) StartOS-managed per-name LE certificate (the convention, works with any DNS host).
  - (b) Package-managed wildcard via DNS-01 with passthrough. To stay generic it would need a multi-provider ACME client (e.g. lego) and a stored DNS API token.
  - Verified 2026-12-01:
    - StartOS passthrough (`protocol: null`, `secure: {ssl: true}`, `addSsl: null`) is routed by SNI, and the container is its own ACME client (SDK `interfaces.md`, "Serving Your Own TLS").
    - lego has a `vercel` DNS provider, configured with `VERCEL_API_TOKEN` and optionally `VERCEL_TEAM_ID`. Source: lego docs.
    - Vercel tokens are scoped to an account, a team or a project; no DNS-only scope was found. Source: vercel.com/docs/accounts/access-tokens.
    - Let's Encrypt enforces the RFC 8657 CAA parameters `accounturi` and `validationmethods`. Source: letsencrypt.org/docs/caa.
  - Three tiers presented to the user on 2026-12-01:
    1. (a): no stored secret, but the name lands in CT.
    2. (b) with a Vercel token stored directly: a broad credential.
    3. (b) hardened: `_acme-challenge` delegated by CNAME to a separate zone with a scoped token, plus CAA `accounturi` pinning.
  - Under every tier the name still leaks via TLS SNI on the wire and passive DNS. Tailscale traffic content is end-to-end WireGuard regardless.
  - Not yet verified: lego's CNAME following, and Vercel's support for CAA records.
  - Q1 answered on 2026-12-01: router port forward, and the user has NAT loopback.
- **Q3. CI: answered.** Use the reusable workflows `@master`, exactly like the other packages (user, 2026-11-25).
- **End goal (user, 2026-11-25):** sideload on <server> and connect its Tailscale service to this Headscale, with thorough checks before sideloading so the production server can't be destabilised.
  Proposed pre-sideload gates for Phase 4:
  - Run the container locally with the generated config.
  - Install first on a **throwaway StartOS VM** (x86 ISO under Hyper-V/QEMU) if feasible.
  - Take a full StartOS backup.
  - Check free disk and RAM.
  - Write a rollback plan for the Tailscale service. Re-pointing it to Headscale logs it out of its current tailnet.
- **Q4. Dev tooling: answered, yes** (user, 2026-11-25). Add eslint, `node --test` unit tests, pre-commit with gitleaks, and Dependabot.
- **Q5. riscv64: recommendation is to skip it.** The user asked for my opinion; awaiting confirmation. Reasons: upstream ships no riscv64 image; a self-built one would be untested; no reference wrapper ships it.
- **Q6. Future contact: no answer.** Treated as **no contact**; it can be revisited at Phase 6.

## 9. Sources

- Start9 monorepo `Start9Labs/start-technologies` @ `start-sdk/v4.1.0` (`727b6c6fcbf8fe9c840e93f680c14503653e7a60`):
  - `projects/start-sdk/docs/src/{publishing,new-package-checklist,interfaces,manifest,versions,recipe-primary-url,recipe-prebuilt-image,tasks,actions}.md`
  - `projects/start-sdk/docs/package-template/`
  - `projects/start-os/docs/src/{authorities,clearnet,private-domains,cli-reference}.md`
  - `.github/workflows/{build,release}.yml`
- Reference wrappers, cloned 2026-11-25 to `~/src/_smoke/refs/`: `Start9-Community/tailscale-startos`, `Start9Labs/bitcoin-core-startos` (32.x), `Start9Labs/vaultwarden-startos`, `Start9Labs/nextcloud-startos`.
- Headscale `v0.29.7`: `config-example.yaml`, `CHANGELOG.md`, `docs/setup/{upgrade,requirements}.md`, `docs/setup/install/container.md`, `docs/ref/{tls,dns,policy,routes,derp,debug}.md`, `docs/ref/integration/reverse-proxy.md`, `docs/about/{faq,clients}.md`, `hscontrol/{app.go,debug.go,grpcv1.go,types/config.go,db/versioncheck.go,dns/extrarecords.go}`, `.goreleaser.yml`, `.github/workflows/release.yml`.
- https://community.start9.com/t/5395; registries listed via `start-cli registry package index`; `gh search repos|issues`; `gh api orgs/{Start9-Community,Start9Labs}/repos`.
- npm audit of a lockfile resolved from the 4.1.0 template: 2 low (`fast-xml-parser` quadratic CPU on malformed XML, via the SDK). No install scripts.
