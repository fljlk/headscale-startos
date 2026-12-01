# 0003 — `server_url` comes from the primary URL and must be public HTTPS on 443

- Status: Proposed
- Origin: **StartOS convention.** `setupPrimaryUrl` is the SDK recipe. The validation rules are **our own**.
- Date: 2026-12-01

## Context

Clients pin `server_url`, so changing it later means every node has to re-login. Clients assume HTTPS on 443. MagicDNS rejects a `base_domain` that equals the `server_url` host or is a suffix of it.

StartOS lets the operator choose where an interface is reachable. The SDK provides `sdk.setupPrimaryUrl({ …, ssl: true, fallback: false, filter })`:

- it adds a "Set Primary URL" action;
- `bestUsable(effects).const()` returns `null` until the operator chooses;
- `setupTask('critical', …)` blocks start until then (`recipe-primary-url.md`, `interfaces.md` §Choosing a primary URL).

## Decision

- **Filter:** `server_url` is the primary URL of the control-server interface, limited to **public domain** addresses with TLS. LAN IPs, `.local` and onion addresses are excluded, since Tailscale clients off the LAN can't use them.
- **Critical task:** a critical task ("Choose the public address of your Headscale server") is raised on install. The daemon refuses to start while the URL is `null`.
- **Pre-start validation** (pure functions, unit-tested). The check fails with an actionable message when any of these holds:
  - the scheme isn't `https`;
  - the port isn't 443 or absent;
  - the host is an IP;
  - `base_domain` equals the host or is a suffix of it;
  - in mode B, the host isn't exactly one label under the wildcard zone.
- **Changing the URL later:** allowed. The action's description warns that every node will need to log in again.

## Consequences

- No `http://` control servers and no non-443 ports. The README states this limitation.
- **[to verify in Phase 3]** Can the filter express "public domain only", or do we filter inside `get`? We stay on documented SDK filter fields and fall back to validating in the pre-start check.
