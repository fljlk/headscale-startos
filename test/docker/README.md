# Docker verification harness

These scripts run the package's real images on a workstation with Docker, using the package's own config generators (`startos/lib`) and the same pinned images, user IDs and mounts. Nothing here is packaged, run by StartOS or run by CI.

## Scripts

Run each with `bash test/docker/<script>` from anywhere. They print what they observe; read the output against the "What it proves" column.

| Script | What it proves |
|---|---|
| `test_lego.sh` | lego v5 DNS-01 wildcard issuance as UID 65532 with only `/data/acme`, offline against Pebble. The env file round-trips byte for byte, and a second run skips renewal |
| `test_clients.sh startos` | Tailscale clients log in through a TLS-terminating raw-TCP proxy (StartOS-certificate mode). The same-user policy holds; no gRPC or metrics listener |
| `test_clients.sh wildcard` | The same, with TLS passed through by SNI and Headscale serving the wildcard certificate. gRPC is on loopback only |
| `test_headplane.sh` | Headplane starts with the generated config, its own folder and a read-only `config.yaml`, and API-key login works. Also: invalid policies and config clashes are rejected |
| `test_reset.sh` | The certificate-reset wrapper removes exactly lego's four certificate files, then runs the wrapped command. Expected output: `lego-would-run`, then `left: keep.txt` |

The `.ts` files (`gen_hs.ts`, `gen_hp.ts`, `lego_args.ts`, `reset_args.ts`) are helpers: each runs a function from `startos/lib`, so the tests exercise the shipped code.

## Requirements

- Docker, running.
- Node (see `.nvmrc`), loaded through nvm: the scripts source `~/.nvm/nvm.sh`.
- `openssl`, and `npm ci` already run.

Scratch data goes to `test/docker/.work/` (gitignored). Test images are pinned by per-arch digest in the scripts; [`UPDATING.md`](../../UPDATING.md) says how to refresh them.
