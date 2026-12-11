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

- **Build from source.** `images/headscale.Dockerfile` fetches a pinned commit of `juanfont/headscale`, checks the commit hash, applies one patch, and builds it as upstream's ko image does: `CGO_ENABLED=0`, `-trimpath`, the binary at `/ko-app/headscale` on `gcr.io/distroless/base-debian13`, user 0. The Go and distroless base images are pinned by index digest. The build cross-compiles, so the arm64 image needs no emulation.
- **One patch: the deSEC provider.** Headscale's provider registry (`hscontrol/dns/provider.go`) lacks deSEC, the DNS host of the maintainer's domain. `images/headscale-desec.patch` adds `github.com/libdns/desec` v1.1.1 (setting `token`) to `go.mod`, `go.sum` and the registry, the same way the other providers are listed. It is small and fails loudly: `git apply` stops the build if a commit bump moves those lines. Drop it once upstream has deSEC.
- **Version:** `0.30.0-alpha.0:<revision>`. It sorts after `0.29.8` and before `0.30.0`, so the release can replace it ([ADR 0007](0007-upgrade-one-minor-at-a-time.md) holds: one minor step). `upstream.json` writes it as `0.30.0~alpha.0` for `sort -V`, with the commit.
- **Config and CLI** follow 0.30. `headscale check config` and `headscale check policy` validate what the package writes.
- **Node certificates** are an opt-in action. It offers the providers whose settings are plain values (`cloudflare`, `desec`, `digitalocean`, `gigahost`, `hetzner`, `ovh`, `porkbun`, `powerdns`, `rfc2136`). `acmedns` needs a registration per node and `googleclouddns` a credential file path, so they are left out. Each setting goes in its own `0600` file under `/data/dnschallenge`, which `config.yaml` names as `file:`. `config.yaml` is readable by Headplane, and holds no credential. An optional DNS zone (`dns.certificates.zone`) is for a provider zone that is a parent of the MagicDNS base domain, for example `example.com` for `ts.example.com`.
- **Back to release images** when Headscale 0.30.0 is released: [`UPDATING.md`](../../UPDATING.md).

## Consequences

- The package runs code that has no upstream release, plus the deSEC patch. Upstream may still change the database or the configuration before 0.30.0, and each commit bump needs the same checks as a minor upgrade.
- Going back to 0.29 means restoring a backup taken before the upgrade.
- Headplane 0.8.2 keeps working: it reads the config leniently and uses `/api/v1`, which 0.30 keeps. Headscale no longer sends client versions to peers, so Headplane shows them as unknown ([tale/headplane#693](https://github.com/tale/headplane/issues/693)).
- The Docker test harness (`test/docker/`) still pins the 0.29.8 image and does not cover this build.
