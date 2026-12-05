# Wildcard certificate with a locked-down DNS token

This guide sets up the package's **Wildcard (DNS-01)** certificate mode, so your Headscale hostname never appears in public Certificate Transparency (CT) logs. The only secret stored on your server is a DNS token that can do almost nothing if stolen.

It uses [deSEC](https://desec.io), a free, non-profit DNS host, for a small throwaway "challenge zone". Your own domain stays wherever it is now. Any DNS host that supports CNAME (and ideally CAA) records works.

> **Do you need this?** The default **StartOS certificate** mode needs no DNS token at all. Use it unless you want your server's hostname kept out of CT logs. Even with a wildcard certificate, the name remains visible in DNS lookups and in TLS traffic on the network.

## How it works

```
Let's Encrypt asks for proof at   _acme-challenge.example.com   (TXT)
Your DNS host has a permanent     _acme-challenge.example.com   CNAME → _acme-challenge.yourzone.dedyn.io
Headscale (lego) writes the TXT   _acme-challenge.yourzone.dedyn.io   using a deSEC token that can
                                  write ONLY that one TXT record, ONLY from your IP
Let's Encrypt issues              *.example.com   (CT logs show only the wildcard)
```

**Optional:** a CAA record on `example.com` then allows wildcard certificates **only** for your server's own Let's Encrypt account. A stolen token alone can't get a certificate.

Throughout this guide, replace:

| Placeholder | Meaning |
|---|---|
| `example.com` | your domain |
| `hs.example.com` | your Headscale name: pick a label that isn't "headscale" or easy to guess |
| `yourzone.dedyn.io` | your deSEC challenge zone: pick a name unrelated to your domain |
| `203.0.113.10` | your home (or StartTunnel) public IPv4 |

## Before you start

- **Your domain:** one whose DNS lets you add CNAME, A and (ideally) CAA records.
- **Public reachability on port 443:** either a router forward of TCP 443 to your StartOS server, or a StartTunnel gateway.
- **Static IP:** if your public IP changes, skip the IP lock in step 2 and keep your A record updated.

## Step 1: create the challenge zone at deSEC

1. **Account:** sign up at <https://desec.io> (free) and confirm your email. Set up two-factor authentication **after** step 2, since deSEC limits what login tokens can do until 2FA is completed.
2. **Zone:** create the challenge zone. Either use deSEC's website ("create a new domain" under `dedyn.io`; one is allowed per account), or let the commands below create it. It holds nothing but the challenge record.

## Step 2: create the locked-down token

These commands log in, create a token restricted to one TXT record, and log out again, which deletes the temporary login token. Nothing is written to disk. The token is shown **once**: keep it for step 5.

### Windows (PowerShell)

Log in:

```powershell
$email = Read-Host "deSEC email"
$pw = Read-Host "deSEC password" -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pw))
$login = Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/auth/login/" -ContentType "application/json" -Body (@{ email = $email; password = $plain } | ConvertTo-Json)
Remove-Variable plain
$h = @{ Authorization = "Token $($login.token)" }
```

Set your values:

```powershell
$zone = "yourzone.dedyn.io"
$ip = "203.0.113.10"
```

Create the zone, only if you didn't create it on the website:

```powershell
Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/domains/" -Headers $h -ContentType "application/json" -Body (@{ name = $zone } | ConvertTo-Json)
```

Create the token: IP-locked, and it expires if unused for 120 days. Drop `allowed_subnets` if your IP isn't static.

```powershell
$t = Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/auth/tokens/" -Headers $h -ContentType "application/json" -Body (@{ name = "headscale-acme"; max_unused_period = "120 00:00:00"; allowed_subnets = @("$ip/32") } | ConvertTo-Json)
```

Policy 1, the default: deny all writes.

```powershell
Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/auth/tokens/$($t.id)/policies/rrsets/" -Headers $h -ContentType "application/json" -Body '{"domain":null,"subname":null,"type":null}'
```

Policy 2, the only allowed write: TXT at `_acme-challenge` in your zone.

```powershell
Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/auth/tokens/$($t.id)/policies/rrsets/" -Headers $h -ContentType "application/json" -Body (@{ domain = $zone; subname = "_acme-challenge"; type = "TXT"; perm_write = $true } | ConvertTo-Json)
```

Review the two policies:

```powershell
Invoke-RestMethod -Uri "https://desec.io/api/v1/auth/tokens/$($t.id)/policies/rrsets/" -Headers $h
```

Show the token once, and keep it for step 5:

```powershell
$t.token
```

Log out (this deletes the login token):

```powershell
Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/auth/logout/" -Headers $h
```

### Linux or macOS (bash, with `curl` and `jq`)

Log in:

```sh
read -r -p "deSEC email: " EMAIL; read -r -s -p "deSEC password: " PW; echo
LOGIN=$(jq -n --arg e "$EMAIL" --arg p "$PW" '{email:$e,password:$p}' | curl -sS -X POST https://desec.io/api/v1/auth/login/ -H 'Content-Type: application/json' --data @- | jq -r .token)
unset PW
```

Set your values:

```sh
ZONE=yourzone.dedyn.io; IP=203.0.113.10
```

Define a helper that calls the API with the login token:

```sh
api() { curl -sS -H "Authorization: Token $LOGIN" -H 'Content-Type: application/json' "$@"; }
```

Create the zone, only if you didn't create it on the website:

```sh
api -X POST https://desec.io/api/v1/domains/ --data "{\"name\":\"$ZONE\"}"
```

Create the token (drop `allowed_subnets` if your IP isn't static):

```sh
T=$(api -X POST https://desec.io/api/v1/auth/tokens/ --data "{\"name\":\"headscale-acme\",\"max_unused_period\":\"120 00:00:00\",\"allowed_subnets\":[\"$IP/32\"]}")
TID=$(echo "$T" | jq -r .id)
```

Add the two policies (default deny, then the one allowed write):

```sh
api -X POST "https://desec.io/api/v1/auth/tokens/$TID/policies/rrsets/" --data '{"domain":null,"subname":null,"type":null}'
api -X POST "https://desec.io/api/v1/auth/tokens/$TID/policies/rrsets/" --data "{\"domain\":\"$ZONE\",\"subname\":\"_acme-challenge\",\"type\":\"TXT\",\"perm_write\":true}"
```

Show the token once, keep it for step 5, then log out:

```sh
echo "$T" | jq -r .token
api -X POST https://desec.io/api/v1/auth/logout/
```

## Step 3 (optional): check the lock

With the new token, check that writing the challenge record works and that anything else is refused. Run this from the IP you locked it to. PowerShell, in the same window:

```powershell
$s = @{ Authorization = "Token $($t.token)" }
```

Allowed: create, then delete, a TXT record at `_acme-challenge`.

```powershell
Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/domains/$zone/rrsets/" -Headers $s -ContentType "application/json" -Body (@{ subname = "_acme-challenge"; type = "TXT"; ttl = 3600; records = @('"lock-test"') } | ConvertTo-Json)
Invoke-RestMethod -Method Delete -Uri "https://desec.io/api/v1/domains/$zone/rrsets/_acme-challenge/TXT/" -Headers $s
```

Refused: any other record (expect 403).

```powershell
try { Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/domains/$zone/rrsets/" -Headers $s -ContentType "application/json" -Body (@{ subname = "www"; type = "A"; ttl = 3600; records = @("192.0.2.1") } | ConvertTo-Json); "UNEXPECTED: write allowed" } catch { "Refused as expected: $($_.Exception.Response.StatusCode)" }
```

## Step 4: records at your domain's DNS host

Add these two records:

| Name | Type | Value |
|---|---|---|
| `_acme-challenge.example.com` | CNAME | `_acme-challenge.yourzone.dedyn.io` |
| `hs.example.com` | A | `203.0.113.10` |

Don't add the CAA record yet; it comes in step 7. Check the CNAME once it's live:

```powershell
Resolve-DnsName _acme-challenge.example.com -Type CNAME
```

On Linux or macOS: `dig +short CNAME _acme-challenge.example.com`.

## Step 5: configure the package in StartOS

1. **Certificate mode.** In **Headscale → Actions → Certificate mode**, set:
   - Mode: **Wildcard (DNS-01)**
   - DNS provider: `desec`
   - Certificate authority: **Let's Encrypt staging** (testing)
   - Credential 1: name `DESEC_TOKEN`, value: the token from step 2
   - Credential 2: name `DESEC_PROPAGATION_TIMEOUT`, value `600`. deSEC's minimum TTL can make new records take a few minutes to be visible.
2. **Public domain.** On the **Control Server** interface, add `hs.example.com` as a public domain on your router (or StartTunnel) gateway. If asked for a certificate authority, choose **Local Root CA**: in this mode Headscale serves its own wildcard certificate, and StartOS only routes the connection.
3. **Primary URL.** Run **Set primary URL** and choose `https://hs.example.com`.
4. **Start and check.** Start Headscale and watch the **Certificate** health check. The first issuance takes a few minutes; the logs show lego's progress.

## Step 6: make it reachable

Forward TCP 443 on your router to your server's LAN address (or rely on StartTunnel). StartOS answers only names it serves; connections for any other name are refused.

Test from outside your network, for example a phone on mobile data. A staging certificate is not trusted by browsers or apps, which is expected; you'll switch to production next.

## Step 7: switch to production and pin the CA

1. **Production.** Run **Certificate mode** again and change the CA to **Let's Encrypt production**. Leave the credential fields empty to keep the stored token. Wait for the **Certificate** check to turn green.
2. **CAA line.** Run **Certificate status** and copy the suggested CAA record. It names your production ACME account.
3. **Add it.** Add the record at your domain's DNS host:

   ```
   example.com.  CAA  0 issuewild "letsencrypt.org; accounturi=https://acme-v02.api.letsencrypt.org/acme/acct/…; validationmethods=dns-01"
   ```

   `issuewild` restricts **wildcard** certificates only. Normal certificates for your other sites, such as a website hosted elsewhere, are unaffected. Not every DNS host or plan allows CAA records; check yours.
4. **Log in a device.** Create a user and an auth key with the package's actions, then log a device in with your server address as the login server.

## Maintenance

- **Renewal is automatic:** lego checks twice a day and renews when due; Headscale restarts briefly to load the new certificate. Each renewal uses the token, so it never hits the 120-day "unused" expiry.
- **Replace the token:** create a new one (step 2) and enter it in **Certificate mode**; then delete the old one:
  - in deSEC's web interface;
  - or log in again and run `DELETE https://desec.io/api/v1/auth/tokens/<id>/`.
- **Leaving wildcard mode:** switching back to the StartOS certificate erases the stored token from the server. Delete it at deSEC too.

## Troubleshooting

| Symptom (Headscale logs / Certificate check) | Likely cause |
|---|---|
| lego times out waiting for propagation | The CNAME is missing or wrong, or propagation needs longer: raise `DESEC_PROPAGATION_TIMEOUT` |
| 403 from deSEC | The token's IP lock doesn't match your current public IP, or the policy names a different zone |
| 429 from deSEC | Rate limit (about 100 record changes per hour per zone); wait and retry |
| "Address" check fails in wildcard mode | The primary URL must be exactly one label under your domain, e.g. `hs.example.com`, not `a.b.example.com` |
| Production renewal refused after adding CAA | The CAA record names another account, such as the staging one; copy it again from **Certificate status** in production |
