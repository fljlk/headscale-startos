# 0001 — StartOS terminates TLS and forwards raw TCP (default certificate mode)

- Status: Accepted
- Origin: **StartOS convention** for certificates: StartOS-managed ACME. **Own choice** for the binding type.
- Date: 2026-12-01

## Context

Tailscale clients open the control channel with `POST/GET /ts2021` and the header `Upgrade: tailscale-control-protocol`. Any proxy in front of Headscale has to pass that arbitrary HTTP upgrade over HTTP/1.1 (upstream `docs/ref/integration/reverse-proxy.md`).

The SDK offers three arrangements (`interfaces.md`):

1. **HTTP proxy with TLS termination** (`protocol: 'http'` + `addSsl`). StartOS parses HTTP and adds `X-Forwarded-*` headers. Nothing documents whether it relays custom `Upgrade` values.
2. **Raw TCP with TLS termination** (`protocol: null` + `addSsl`). StartOS decrypts TLS with its own certificate, including ACME on public domains, then pipes bytes without parsing HTTP. The client's source IP is preserved.
3. **Passthrough.** The container serves its own TLS (ADR 0002).

## Decision

Default mode, "StartOS certificate": arrangement 2.

- **Binding:** one port, Headscale's `listen_addr` on `[::]:8080` (the SDK requires IPv6 for non-proxied bindings), with `protocol: null` and `addSsl: { alpn: ['http/1.1'], preferredExternalPort: 443 }`.
- **Headscale config:** `tls_*` stays empty. StartOS preserves the source IP, so `trusted_proxies` is not needed.

## Consequences

- **Certificate:** zero certificate handling in the package, the most conventional option for review.
- **CT logs:** the exact hostname is published in Certificate Transparency logs. [ADR 0002](0002-optional-wildcard-dns01.md) is the opt-in remedy.
- **Verified on a real StartOS:** Tailscale clients log in through the raw-TCP binding, so the upgrade passes. In wildcard mode, SNI passthrough works and Headscale serves its own certificate. Arrangement 1 was not needed.
