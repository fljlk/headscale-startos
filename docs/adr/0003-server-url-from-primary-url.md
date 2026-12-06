# 0003 — `server_url` comes from the primary URL and must be public HTTPS on 443

- Status: Accepted
- Origin: **StartOS convention.** `setupPrimaryUrl` is the SDK recipe. The validation rules are **our own**.
- Date: 2026-12-01

## Context

Clients pin `server_url`, so changing it later means every node has to re-login. Clients assume HTTPS on 443. MagicDNS rejects a `base_domain` that equals the `server_url` host or is a suffix of it.

StartOS lets the operator choose where an interface is reachable. `sdk.setupPrimaryUrl` adds a "Set Primary URL" action, and `bestUsable(effects)` returns `null` until the operator chooses (`recipe-primary-url.md`, `interfaces.md` §Choosing a primary URL).

## Decision

- **Filter:** `server_url` is the primary URL of the control-server interface, limited to **public domain** addresses with TLS (`filter: { visibility: 'public', kind: 'domain' }`, `ssl: true`, `fallback: false`). LAN IPs, `.local` and onion addresses are excluded, since Tailscale clients off the LAN can't use them. The SDK filter expresses this directly, so nothing is filtered in `get`.
- **Critical task:** raised on install. The daemon refuses to start while the URL is `null`.
- **Pre-start validation:** pure functions in `startos/lib/validate.ts`, unit-tested, failing with an actionable message. The rules are listed under the **Address** check in the README (*Health Checks*).
- **Changing the URL later:** allowed. The action warns that every node will need to log in again.

## Consequences

- No `http://` control servers and no non-443 ports (README, *Limitations and Differences*).
