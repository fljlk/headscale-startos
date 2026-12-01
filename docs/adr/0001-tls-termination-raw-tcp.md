# 0001 — StartOS terminates TLS and forwards raw TCP (default certificate mode)

- Status: Proposed
- Origin: **StartOS convention** for certificates: StartOS-managed ACME. **Own choice** for the binding type.
- Date: 2026-12-01

## Context

Tailscale clients open the control channel with `POST/GET /ts2021` and the header `Upgrade: tailscale-control-protocol`. Any proxy in front of Headscale has to pass that arbitrary HTTP upgrade over HTTP/1.1 (upstream `docs/ref/integration/reverse-proxy.md`).

The SDK offers three arrangements (`interfaces.md`):

1. **HTTP proxy with TLS termination** (`protocol: 'http'` + `addSsl`). StartOS parses HTTP and adds `X-Forwarded-*` headers. Nothing documents whether it relays custom `Upgrade` values.
2. **Raw TCP with TLS termination** (`protocol: null` + `addSsl`). StartOS decrypts TLS with its own certificate, including ACME on public domains, then pipes bytes without parsing HTTP. The client's source IP is preserved.
3. **Passthrough.** The container serves its own TLS (ADR 0002).

## Decision

**Mode A, the default:**

- **Binding:** one port, the Headscale `listen_addr` on `[::]:8080` (IPv6 and IPv4; the SDK requires IPv6 for non-proxied bindings). It uses `protocol: null` and `addSsl: { alpn: ['http/1.1'], preferredExternalPort: 443 }`.
- **Interface:** a single interface of type `api`, "Control server". It has no UI.
- **Headscale config:** `tls_*` stays empty. Because StartOS preserves the source IP, `trusted_proxies` is not needed.
- **Fallback if Phase 4 shows the upgrade doesn't pass:** first try arrangement 1, then make passthrough (ADR 0002) the only mode, with self-issued HTTP-01 / TLS-ALPN-01 replaced by lego.

## Consequences

- **Certificate:** zero certificate handling in the package, which is the most conventional option for review.
- **CT logs:** the exact hostname is published in Certificate Transparency logs. This is documented, and ADR 0002 is the opt-in remedy.
- **Untested risk:** the upgrade has not been tested through StartOS. That is the top risk for Phase 4.
