# 0008 — Don't override client DNS; keep node expiry at the upstream default, adjustable by action

- Status: Proposed
- Origin: **Own choice.** The DNS setting deviates from upstream; the node-expiry setting keeps upstream's default.
- Date: 2026-12-01

## Context

- **DNS:** upstream's example config sets `override_local_dns: true` with `nameservers.global` set to Cloudflare. Every client would then send all its DNS queries to a third party chosen by the package. That is a privacy decision the operator never made.
- **MagicDNS:** it needs `base_domain`, which must not equal or be a suffix of the `server_url` host.
- **Node expiry:** `node.expiry: 0` means node keys never expire, and tagged nodes are always exempt. Tailscale SaaS uses 180 days. With expiry on, a headless client such as the StartOS Tailscale service drops off the tailnet until someone logs it in again. For a home server reached remotely, that is a lock-out risk.

## Decision

- **DNS defaults:**
  - `magic_dns: true`;
  - `base_domain: tailnet.internal`. The `.internal` TLD is reserved by ICANN for private use, and it can never collide with a public `server_url`.
  - `override_local_dns: false`, with no global nameservers, so clients keep their own resolvers.
- **"DNS settings" action:**
  - change the base domain, validated against the collision rule;
  - optionally force global nameservers, with a privacy warning.
- **Node expiry:** keep `0` (upstream). A "Node key expiry" action can set a duration, and the README explains the trade-off and that tagged nodes are exempt.

## Consequences

- No DNS traffic goes to a third party by default.
- **Weaker default against stolen devices:** a stolen device stays authorised until an admin expires it. The README points to the "Remove node" action, which runs `nodes expire`.
