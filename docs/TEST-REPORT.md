# TEST REPORT: Phase 5, end-to-end on StartOS

Operator-specific identifiers are replaced with placeholders (ADR 0009):
- `<server>`: the StartOS server;
- `<LAN IP>`: its address;
- `<label>.<operator-domain>`: the future public name.

## Stage 1: private-only install (2026-12-05) ✅

**Conditions:**
- no DNS record and no router change;
- the server's existing Tailscale service untouched;
- nothing reachable from the internet.

**Pre-flight (read-only):**
- StartOS 0.4.2.1 on x86_64 (the package needs ≥ 0.4.2);
- memory 8.9 / 63.9 GiB in use; disk 297 GB free; CPU 0.3 %;
- no `headscale` package present.

**Package:**
- `headscale_x86_64.s9pk`, version `0.29.8:0`, built from commit `187e6c7` with no local changes;
- SHA-256 `5862d366fc725f1f5ef375e62897536218dc04fcbe634f21bc3b5c2fed979a27`;
- sideloaded with the user's approval: `start-cli package install --sideload … --trust`. `--trust` accepts the developer signer; signature and integrity checks still run.

**Placeholder address:**
- Stage 1 needs a public HTTPS address before the service starts, so a placeholder public domain `hs-stage1.example.com` was added to the Control Server interface, with the user's approval.
- It uses the **Local Root CA**: no Let's Encrypt contact, no CT entry, no DNS and no forward.

| # | Check | Result |
|---|---|---|
| 1 | Install and init | `installed`, init complete; 21 actions registered; hosts `control` and `admin` |
| 2 | Critical task before configuration | **Set primary URL** raised as critical; the service stays stopped |
| 3 | Bindings | `control`: raw TCP with StartOS TLS (`addSsl`, ALPN `http/1.1`, no HTTP proxy). `admin`: HTTP proxy with a basic-auth gate |
| 4 | Primary-URL picker (V5) | Offers only `https://hs-stage1.example.com`: no `.local`, LAN IP or onion address |
| 5 | Start | Task cleared; health checks `address`, `headscale` and `headplane` all green |
| 6 | Non-root and mounts (V4) | Headscale and Headplane run as UID 65532 with the narrow mounts, including Headplane's read-only file mount; no errors |
| 7 | StartOS proxy, LAN | `GET https://hs-stage1.example.com/health` via `<LAN IP>:443` returns `{"status":"pass"}`; TLS verifies against the StartOS root CA |
| 8 | **Tailscale login through StartOS (V1)** | Two Tailscale v1.104.7 clients on the PC log in with auth keys from the **Create auth key** action and reach `Running`. **List devices** shows both online. Direct ping between them works |
| 9 | Restart scope: password rotation | **Rotate admin UI password** leaves Headscale running (start count unchanged), and the client stays connected |
| 10 | Restart scope: Headscale setting | **Device key expiry** change restarts Headscale and applies; the client reconnects; health stays green |
| 11 | Admin UI gate | No credentials: 401. Wrong password: 401. New password: 200 |
| 12 | Policy safety net | **Edit access policy** with invalid HuJSON is rejected with Headscale's message; live policy kept, no restart, connectivity intact |
| 13 | Certificate status | Works in StartOS-certificate mode; withholds a CAA record outside production |
| 14 | Duplicate user | **Create user** with an existing name fails with a clear error |

**Found and fixed during Stage 1:**
- F15: **DNS settings** accepted a base domain that clashes with the primary URL, which would stop Headscale at its next start. It is now rejected up front (`fix: refuse a MagicDNS base domain…`).

**Not tested in Stage 1:**
- **Backup and restore:** the only target on the server is a data disk, and `backup create` backs up every package. This needs a dedicated target and the user's decision.
- **Uninstall and reinstall:** to be done when replacing the placeholder address before Stage 2.
- **Wildcard mode, Let's Encrypt and public reachability:** that's Stage 2.

**Incident note:**
- **What happened:** a `db dump` used for inspection printed the admin UI gate password into the operator's terminal session.
- **What was done:** the dump file was deleted, and the password was rotated in check 9. The old value no longer works (check 11).
- **How it's prevented:** later status queries extract status fields only.

## Stage 2: public, wildcard certificate (pending)

## Stage 3: the server's Tailscale service switches to Headscale (pending)
