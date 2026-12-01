# 0002 — Optional wildcard certificate via DNS-01, with TLS passthrough

- Status: Proposed
- Origin: **Own choice.** No reference package obtains its own certificates for a public domain.
- Date: 2026-12-01

## Context

StartOS issues one Let's Encrypt certificate per exact hostname. Every certificate is published in Certificate Transparency (CT) logs, and scanners watch those logs. The Headscale hostname therefore becomes public, together with the IP it resolves to, minutes after the first issuance. Some operators want to keep that hostname out of CT.

A wildcard certificate (`*.example.com`) hides the label, but it can only be validated with DNS-01. That needs write access to DNS.

The SDK supports **TLS passthrough** (`protocol: null`, `secure: { ssl: true }`, `addSsl: null`). StartOS routes the connection by SNI to the container, which serves its own certificate and is "its own ACME client" (SDK `interfaces.md`, *Serving Your Own TLS*).

Headscale's built-in ACME supports only HTTP-01 and TLS-ALPN-01 (`hscontrol/app.go` v0.29.7), not DNS-01. It loads `tls_cert_path`/`tls_key_path` once at startup (`tls.LoadX509KeyPair`, `app.go:1119`), and SIGHUP reloads only the policy (`app.go:934`). So a renewed certificate takes effect only after a restart.

## Decision

Offer an opt-in **certificate mode B, "Wildcard (DNS-01)"**. The default stays mode A (ADR 0001).

- **ACME client:** the official `goacme/lego` image, pinned by digest (ADR 0006). It supports about 150 DNS providers, so the package stays provider-agnostic. Version: the newest release at least 14 days old when Phase 3 starts.
- **Inputs, set by an action:**
  - the DNS provider code (a lego provider name);
  - the provider credentials, as KEY=VALUE pairs;
  - the ACME contact email (optional);
  - the CA: Let's Encrypt staging or production;
  - the wildcard zone. It is derived from the primary URL by dropping the first label, and must be its parent.
- **Storage:** credentials are written to a `0600` env file on the volume. They never go into `store.json`, action results, logs or argv; lego reads them with `--env-file`.
- **Issuance:** a oneshot runs `lego run` for `*.<zone>` only, without the apex. It must succeed before Headscale starts.
- **Renewal:** a long-running daemon runs `lego run` twice a day. lego renews only when due. The main program watches the certificate file, so a renewed certificate restarts Headscale with a few seconds of client reconnects.
- **Health checks:**
  - "Certificate": days to expiry. It warns under 14 days and fails when expired.
  - "Primary URL inside the wildcard zone": fails when the URL is outside the zone.
- **Binding:** passthrough on external port 443. Headscale serves TLS itself with `tls_cert_path`/`tls_key_path`, and `grpc_listen_addr` is set to `127.0.0.1:50443` (see ADR 0005).
- **Hardening guidance, in the README and instructions; not enforced, since the package cannot see the operator's DNS:**
  1. Delegate `_acme-challenge.<zone>` by CNAME to a record in a separate zone. Host that zone with a provider that can scope a token to one TXT record. lego follows CNAMEs by default since v4.9.0 (`LEGO_DISABLE_CNAME_SUPPORT` disables it).
  2. Publish CAA `issuewild "letsencrypt.org; accounturi=<account URL>; validationmethods=dns-01"`. Let's Encrypt enforces RFC 8657. The package shows the ACME account URL in an action for this.
  3. Use staging for the first run.

## Consequences

- With this mode, CT shows only `*.<zone>`. The label still leaks through TLS SNI on the wire, passive DNS, and the A/AAAA record itself. This is documented, and the README makes no confidentiality promise beyond CT.
- **New secret on the box:** the DNS credential, scoped as narrowly as the operator's provider allows. It is included in StartOS backups, which are encrypted.
- **New moving parts:** a second image, a renewal daemon, restarts on renewal, and our own expiry monitoring. These raise the review and maintenance cost.
- In passthrough mode the container's certificate must be valid for every address a client uses. It isn't valid for LAN or `.local` addresses, which Headscale clients don't use; the README says so.
- **Considered and deferred: DNS-PERSIST-01.** A one-time TXT record bound to the ACME account, needing no stored DNS credential. lego v5 has the flag, but only for manual verification. Let's Encrypt targeted production for Q2 2026, but no confirmation was found by 2026-12-01, and the IETF draft (-03) changed the record format. Revisit once Let's Encrypt documents production support.
- **Rejected:** a token for the main zone, such as an account-wide Vercel token. lego supports it, but the docs will recommend against it.
