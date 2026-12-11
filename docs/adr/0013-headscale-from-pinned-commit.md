# 0013 — Build Headscale from a pinned main commit, for node certificates

- Status: Accepted
- Origin: **Own choice.** Deviates from [ADR 0006](0006-image-pinning.md), which pins upstream release images.
- Date: 2026-12-11

## Context

- **The need:** HTTPS for StartOS services on the tailnet. The Tailscale service's HTTPS serve mode asks the control server for a certificate for the node's MagicDNS name (`tailscale cert`). Headscale 0.29 can't issue one.
- **Upstream:** node certificates (`dns.certificates`, `dns.challenge.provider`) are merged on Headscale's main branch for 0.30 ([juanfont/headscale#3554](https://github.com/juanfont/headscale/pull/3554)), but 0.30 is not released. Upstream publishes images for release tags only.
- **0.30 breaks the package's interfaces.** The configuration is strict: an unknown or removed key stops Headscale. `tls_*`, `acme_*`, `grpc_*`, `disable_check_updates` and `derp.update_frequency` moved or went away. gRPC is removed. The CLI is redesigned (positional targets, `check config`, `debug health`, camelCase `-o json` from API v0).
- **Database:** 0.30 upgrades only from 0.29.x, and its migration merges the key tables into `credentials` irreversibly.

## Decision

- **Build from source.** `images/headscale.Dockerfile` fetches a pinned commit of `juanfont/headscale`, checks the commit hash, and builds it unmodified, as upstream's ko image does: `CGO_ENABLED=0`, `-trimpath`, the binary at `/ko-app/headscale` on `gcr.io/distroless/base-debian13`, user 0. The Go and distroless base images are pinned by index digest. The build cross-compiles, so the arm64 image needs no emulation.
- **Version:** `0.30.0-alpha.0:<revision>`. It sorts after `0.29.8` and before `0.30.0`, so the release can replace it ([ADR 0007](0007-upgrade-one-minor-at-a-time.md) holds: one minor step). `upstream.json` writes it as `0.30.0~alpha.0` for `sort -V`, with the commit.
- **Config and CLI** follow 0.30. `headscale check config` and `headscale check policy` validate what the package writes.
- **Node certificates** are an opt-in action. It offers the providers whose settings are plain values (`cloudflare`, `digitalocean`, `gigahost`, `hetzner`, `ovh`, `porkbun`, `powerdns`, `rfc2136`). `acmedns` needs a registration per node and `googleclouddns` a credential file path, so they are left out. Each setting goes in its own `0600` file under `/data/dnschallenge`, which `config.yaml` names as `file:`. `config.yaml` is readable by Headplane, and holds no credential.
- **Back to release images** when Headscale 0.30.0 is released: [`UPDATING.md`](../../UPDATING.md).

## Consequences

- The package runs code that has no upstream release. Upstream may still change the database or the configuration before 0.30.0, and each commit bump needs the same checks as a minor upgrade.
- Going back to 0.29 means restoring a backup taken before the upgrade.
- Headplane 0.8.2 keeps working: it reads the config leniently and uses `/api/v1`, which 0.30 keeps. Headscale no longer sends client versions to peers, so Headplane shows them as unknown ([tale/headplane#693](https://github.com/tale/headplane/issues/693)).
- The Docker test harness (`test/docker/`) still pins the 0.29.8 image and does not cover this build.
