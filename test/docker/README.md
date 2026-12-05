# Docker verification harness (Phase 4)

These scripts reproduce the Phase 4 tests on a workstation with Docker. Results are recorded in `docs/REVIEW.md`. They use the package's own config generators (`startos/lib`) and the same pinned images, user IDs and mounts as the package. Nothing here is packaged or run by StartOS.

| Script | What it proves |
|---|---|
| `test_lego.sh` | lego v5 DNS-01 wildcard issuance as UID 65532 with only `/data/acme`, offline against Pebble. The env file round-trips byte for byte, and a second run skips renewal |
| `test_clients.sh startos` | Tailscale clients log in through a TLS-terminating raw-TCP proxy (StartOS-certificate mode). The same-user policy holds; no gRPC or metrics listener |
| `test_clients.sh wildcard` | The same, with TLS passed through by SNI and Headscale serving the wildcard certificate. gRPC is on loopback only |
| `test_headplane.sh` | Headplane starts with the generated config, its own folder and a read-only `config.yaml`, and API-key login works. Also: invalid policies and config clashes are rejected |

Requirements: Docker, Node (see `.nvmrc`), `openssl`, and `npm ci` already run. Scratch data goes to `test/docker/.work/` (gitignored). Test images are pinned by digest in the scripts.
