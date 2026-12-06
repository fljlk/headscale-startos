# 0002 — Optional wildcard certificate via DNS-01, with TLS passthrough

- Status: Accepted
- Origin: **Own choice.** No reference package obtains its own certificates for a public domain.
- Date: 2026-12-01

## Context

StartOS issues one Let's Encrypt certificate per exact hostname. Every certificate is published in Certificate Transparency (CT) logs, and scanners watch those logs. The Headscale hostname therefore becomes public, together with the IP it resolves to, minutes after the first issuance. Some operators want to keep that hostname out of CT.

A wildcard certificate (`*.example.com`) hides the label, but it can only be validated with DNS-01. That needs write access to DNS.

The SDK supports **TLS passthrough** (`protocol: null`, `secure: { ssl: true }`, `addSsl: null`). StartOS routes the connection by SNI to the container, which serves its own certificate (SDK `interfaces.md`, *Serving Your Own TLS*).

Headscale's built-in ACME supports only HTTP-01 and TLS-ALPN-01, not DNS-01. It loads `tls_cert_path`/`tls_key_path` once at startup, and SIGHUP reloads only the policy. A renewed certificate therefore takes effect only after a restart.

## Decision

Offer an opt-in **certificate mode "Wildcard (DNS-01)"**. The default stays "StartOS certificate" (ADR 0001).

- **ACME client:** the official `goacme/lego` image, pinned by digest ([ADR 0006](0006-image-pinning.md)). It supports about 150 DNS providers, so the package stays provider-agnostic.
- **Zone:** the primary URL's host minus its first label; the certificate is `*.<zone>` (no apex).
- **Credentials:** an env file read with `--env-file`. They never go into `store.json`, action results, logs or argv.
- **Issuance and renewal:** issued before Headscale starts, renewed by a twice-daily check. A renewed certificate restarts Headscale, which costs clients a few seconds of reconnects. See README, *Image and Container Runtime*.
- **Binding:** passthrough on external port 443. Headscale serves TLS itself, and `grpc_listen_addr` stays on loopback ([ADR 0005](0005-admin-surface.md)).
- **Operator hardening is guidance, not enforcement,** because the package cannot see the operator's DNS: delegated challenge zone, CAA pinning, staging first. See [`docs/wildcard-certificate.md`](../wildcard-certificate.md).

## Consequences

- CT shows only `*.<zone>`. The docs make no promise beyond CT ([SECURITY.md](../../SECURITY.md#residual-risks)).
- **New secret on the box:** the DNS credential, scoped as narrowly as the operator's provider allows.
- **New moving parts:** a second image, a renewal daemon, restarts on renewal, and expiry health checks. These raise the review and maintenance cost.
- The certificate is valid only for the public name, so LAN and `.local` addresses show a warning ([README](../../README.md#limitations-and-differences)).
- **Deferred: DNS-PERSIST-01.** A one-time TXT record bound to the ACME account, needing no stored DNS credential. lego v5 supports it only for manual verification, and Let's Encrypt had not documented production support by 2026-12-01. Revisit when it does.
- **Rejected:** recommending an account-wide token for the main zone. lego supports it, but the docs advise against it.
