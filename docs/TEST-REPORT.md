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
| 15 | Uninstall and reinstall | `package uninstall` (data deleted, no `--soft`) removes the package, its addresses and its data. Reinstalling build `7d0bcb7` (SHA-256 `2ce40406…dc53af`, includes F15) gives a clean state: stopped, critical **Set primary URL** task raised, no addresses |

**Found and fixed during Stage 1:**
- F15: **DNS settings** accepted a base domain that clashes with the primary URL, which would stop Headscale at its next start. It is now rejected up front (`fix: refuse a MagicDNS base domain…`).

**Not tested in Stage 1:**
- **Backup and restore:** the only target on the server is a data disk, and `backup create` backs up every package. This needs a dedicated target and the user's decision.
- **Wildcard mode, Let's Encrypt and public reachability:** that's Stage 2.

**Incident note:**
- **What happened:** a `db dump` used for inspection printed the admin UI gate password into the operator's terminal session.
- **What was done:** the dump file was deleted, and the password was rotated in check 9. The old value no longer works (check 11).
- **How it's prevented:** later status queries extract status fields only.

## Stage 2: public, wildcard certificate (passed)

**Prepared (2026-12-05):**
- Headscale reinstalled clean.
- Operator runbook written; it is private, because it names the operator domain.
- CAA `issuewild` pinning was planned after the first production certificate (dropped, see below).

**DNS ready (2026-12-06):**
- **Challenge zone:** a subdomain of the operator domain, delegated to deSEC with NS records. New `dedyn.io` registrations were suspended at deSEC, and the main domain, added at deSEC by mistake, had taken the account's only domain slot (`domain_limit_exceeded`); the guide now covers both cases.
- **Token:** restricted by policy to writing TXT records at `_acme-challenge` of the challenge zone only, IP-locked to the operator's static address, and set to expire if unused for 120 days. The operator created it; it never passed through the assistant.
- **Records at the operator's DNS host:** the `_acme-challenge` CNAME into the challenge zone, and the A record for `<label>.<operator-domain>`. The delegation, CNAME and A record were verified from 1.1.1.1 and 8.8.8.8; deSEC answers authoritatively for the challenge zone.
- **lego:** v5.6.0 follows CNAMEs by default, and its deSEC provider resolves the zone that owns the CNAME target, which matches the token's policy (source check).

**Package on the public name (2026-12-06):**
- **Exposure survey before any forward** (read-only, from the StartOS database): no service had a public address enabled. The only public domain was a disabled leftover on the StartOS UI itself; the operator removed it.
- **Public domain:** `<label>.<operator-domain>` added to the Control Server interface on the router gateway, with no StartOS Let's Encrypt certificate (passthrough). **Certificate mode:** wildcard, `desec`, staging, entered by the operator.
- **First start failed (F16):** lego wrote the challenge record (the token and its policy worked), then timed out after 10 minutes on every attempt.
  - Build `19a22ea`: lego's direct query to deSEC's nameservers (`ns2.desec.org`, UDP 53) timed out from the container, while the PC on the same LAN got an answer in under 20 ms.
  - With that check skipped, StartOS's resolver (`10.0.3.1`) returned the challenge value of an earlier attempt, cached under deSEC's one-hour TTL.
  - Retries were harmless: each authorization was deactivated before validation, and each cost two record changes at deSEC.
- **Fixed build** `d04f852` (SHA-256 `52755fb7…0bb66395`, also brings the Headscale logo icon), sideloaded with the operator's approval over the running install. The same-version sideload kept the data, settings and stored token.

| # | Check | Result |
|---|---|---|
| 16 | Staging issuance | lego waits 180 s, Let's Encrypt validates through the CNAME, and the certificate is written about 3 min 15 s after start |
| 17 | Health after issuance | `address`, `certificate` ("valid for 63 more days"), `headscale` and `headplane` all green; no task raised |
| 18 | Served certificate (LAN, SNI `<label>.<operator-domain>`) | `CN=*.<operator-domain>`, SAN `*.<operator-domain>` only, issuer Let's Encrypt `(STAGING)`; Headscale's own certificate through StartOS passthrough (V2 on real StartOS) |

**Outside test (2026-12-06):** router forward of TCP 443 only; the PC on a phone's mobile-data hotspot (confirmed by a public-IP lookup, not the home address).

| # | Check | Result |
|---|---|---|
| 19 | `https://<label>.<operator-domain>/health` | Passes; only Headscale answers |
| 20 | The bare public IP, the operator's main domain and random names sent to the public IP | TLS alert; StartOS refuses names it doesn't serve |
| 21 | Other ports (22, 8080) | Closed. Port 80 looked open, but it also did for an unused RFC 5737 address: the mobile carrier's proxy, not the server |

**Production (2026-12-06):**
- **F17:** after switching the CA to production, the staging certificate stayed in use. Fixed in `e875312`; the production certificate was issued on the next start.
- **F18:** **Certificate status** showed no account URL. Fixed in `cce2c1f`.

| # | Check | Result |
|---|---|---|
| 22 | Served certificate | Let's Encrypt production, SAN `*.<operator-domain>`, 90 days; verifies against the system trust store |
| 23 | Health | All checks green |
| 24 | Certificate status | Production account URL and the suggested CAA line |

**CAA: not added.** The operator's website host serves the site with its own wildcard certificate for the same domain and publishes its own CAA `issue` records. An `issuewild` pin would have blocked that host's renewals. The guide now tells readers to check this first.

## Stage 3: the server's Tailscale service switches to Headscale (passed)

**Done by the operator in the StartOS UI (2026-12-06),** so no auth key passed through the assistant:
1. **Headscale:** Create User, then one single-use auth key per device.
2. **Phone:** the Tailscale app, with the server address as a custom coordination server and the auth key. The phone's Tailscale account stays in the app, so switching back is one tap.
3. **Server:** the Tailscale service's **Log Out**, then **Sign In with Auth Key** with the server address in **Login Server**. NAT loopback on the router lets it reach the public name from inside.

| # | Check | Result |
|---|---|---|
| 25 | **List Devices** | Both the phone and the server |
| 26 | A service over the tailnet | The phone reaches Vaultwarden through the Tailscale service's **Serve On Tailscale** route in HTTP mode |
| 27 | HTTPS serve mode | Not available: Headscale 0.29.8 can't issue tailnet certificates (merged upstream for a later release, juanfont/headscale#3554) |

**Rollback, if needed:** the Tailscale service's **Log Out**, then **Sign In** with Login Server left blank; on the phone, switch back to the Tailscale account.
