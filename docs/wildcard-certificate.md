# Certificates: choosing a mode, and the locked-down wildcard setup

Headscale's public address needs a TLS certificate that Tailscale apps trust. The package offers three ways to get one, from simplest to most private.

| | Setup | Secret stored on the server | Hostname in public CT logs |
|---|---|---|---|
| **1. StartOS certificate** (default) | Nothing: StartOS gets a certificate for your public domain | None | **Yes** |
| **2. Wildcard, your DNS host's token** | One API token from your DNS host | A token that can usually edit your **whole domain** | No: only `*.example.com` |
| **3. Wildcard, locked-down token** (this guide) | A small delegated "challenge zone" and a restricted token (about 30 minutes) | A token that can write **one TXT record**, from **one IP** | No: only `*.example.com` |

**What "CT logs" means.** Every publicly trusted certificate is published in Certificate Transparency logs. Scanners watch them, so a new hostname gets probed within minutes. With a wildcard certificate, the logs show only `*.example.com`. Your exact hostname stays out of them, although it is still visible in DNS lookups and in TLS traffic on the network.

**Which to pick:**
- **Mode 1** suits most people. Headscale refuses devices without a valid key, so a known hostname is a privacy cost, not an open door. Pick a label you'll keep, since devices pin it.
- **Mode 2** hides the hostname with little effort, but a stolen token could rewrite your domain's records: website, email, everything.
- **Mode 3** hides the hostname, and a stolen token can do almost nothing.

## Mode 1: StartOS certificate

Follow the package instructions:
1. Add a public domain to the **Control server** interface and point it at your server.
2. Forward TCP 443 to your server, or use StartTunnel.
3. Run **Set primary URL**.

Leave **Certificate mode** on **StartOS certificate**.

## Mode 2: wildcard with your DNS host's own token

The package uses [lego](https://go-acme.github.io/lego/dns/), which supports most DNS hosts.

1. **Find your DNS host** on lego's list. Note its **provider code** and the **credential variable names** it expects.
2. **Create an API token** at your DNS host with the least access it allows.
   - For example, at Cloudflare: a token with *Zone / Zone / Read* and *Zone / DNS / Edit*, limited to your one zone. lego reads it as `CF_DNS_API_TOKEN`.
   - Avoid account-wide keys, and tokens that can also manage websites or deployments, if your host offers anything narrower.
3. **Follow steps 5 to 7 below.** Skip the deSEC parts, and use your provider code and credential names instead of `desec` and `DESEC_TOKEN`. The CAA pinning in step 7 also works in this mode.

## Mode 3: wildcard with a locked-down token

This setup uses [deSEC](https://desec.io), a free, non-profit DNS host, for a small "challenge zone" that holds nothing but the certificate challenge record. Your own domain stays wherever it is now.

### How it works

```
Let's Encrypt asks for proof at   _acme-challenge.example.com             (TXT)
Your DNS host has a permanent     _acme-challenge.example.com             CNAME → _acme-challenge.acme-x7.example.com
The challenge zone, at deSEC:     acme-x7.example.com                     (handed to deSEC with NS records)
Headscale (lego) writes the TXT   _acme-challenge.acme-x7.example.com     using a deSEC token that can
                                  write ONLY that one TXT record, ONLY from your IP
Let's Encrypt issues              *.example.com   (CT logs show only the wildcard)
```

**Optional:** a CAA record on `example.com` then allows wildcard certificates **only** for your server's own Let's Encrypt account. A stolen token alone can't get a certificate.

Throughout this guide, replace:

| Placeholder | Meaning |
|---|---|
| `example.com` | your domain |
| `hs.example.com` | your Headscale name: pick a label that isn't "headscale" or easy to guess |
| `acme-x7.example.com` | your challenge zone (see step 1): pick a label that says nothing about Headscale |
| `203.0.113.10` | your home (or StartTunnel) public IPv4 |

### Before you start

- **Your domain:** its DNS host must let you add A, CNAME and NS records, and ideally CAA records. Most do; for example, Vercel lists NS records for "delegating a subdomain to other nameservers".
- **Public reachability on port 443:** either a router forward of TCP 443 to your StartOS server, or a StartTunnel gateway.
- **Static IP:** if your public IP changes, skip the IP lock in step 2 and keep your A record updated.

### Step 1: create the challenge zone at deSEC

1. **Account:** sign up at <https://desec.io> (free) and confirm your email. Set up two-factor authentication **after** step 2: until 2FA login is completed, deSEC's login tokens can't manage domains or tokens.
2. **Don't add your main domain at deSEC** unless you're moving its DNS there. A new account has room for **one** domain, and the limit grows only for domains delegated to deSEC with DNSSEC. If you already added it, delete it; otherwise the next step fails with `domain_limit_exceeded`. Deleting it at deSEC changes nothing for your live DNS.
3. **Choose the challenge zone.** Pick one of these:
   - **A subdomain of your own domain** (recommended, free), such as `acme-x7.example.com`. In deSEC's web interface, open **Domains**, click **+**, and enter the full name. Then, at your domain's DNS host, delegate it to deSEC with two NS records:

     | Name | Type | Value |
     |---|---|---|
     | `acme-x7` | NS | `ns1.desec.io` |
     | `acme-x7` | NS | `ns2.desec.org` |

     Use the nameservers deSEC shows on the domain's page if they differ. If your DNS host can't publish DS records, the delegation isn't DNSSEC-signed. That's fine for this purpose.
   - **A free `dedyn.io` name**, such as `k7q2xw9m.dedyn.io`, created the same way (one per account). deSEC sometimes suspends new `dedyn.io` registrations, which was the case in December 2026. A `dedyn.io` zone needs no NS records.
   - **A separate cheap domain**, delegated entirely to deSEC with DNSSEC.
4. **Check the delegation** (subdomain or separate domain). It may take a few minutes:

   ```powershell
   Resolve-DnsName acme-x7.example.com -Type NS -Server 1.1.1.1 | Select-Object NameHost
   ```

   You should see the two deSEC nameservers. On Linux or macOS: `dig +short NS acme-x7.example.com @1.1.1.1`.

### Step 2: create the locked-down token

These commands log in, create a token restricted to one TXT record, and log out again, which deletes the temporary login token. Nothing is written to disk. The token is shown **once**: keep it for step 5.

#### Windows (PowerShell)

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
$zone = "acme-x7.example.com"
$ip = "203.0.113.10"
```

Create the token: IP-locked, and it expires if unused for 120 days. Drop `allowed_subnets` if your IP isn't static.

```powershell
$t = Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/auth/tokens/" -Headers $h -ContentType "application/json" -Body (@{ name = "headscale-acme"; max_unused_period = "120 00:00:00"; allowed_subnets = @("$ip/32") } | ConvertTo-Json)
```

Policy 1, the default: deny all writes.

```powershell
Invoke-RestMethod -Method Post -Uri "https://desec.io/api/v1/auth/tokens/$($t.id)/policies/rrsets/" -Headers $h -ContentType "application/json" -Body '{"domain":null,"subname":null,"type":null}'
```

Policy 2, the only allowed write: TXT at `_acme-challenge` in your challenge zone.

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

#### Linux or macOS (bash, with `curl` and `jq`)

Log in:

```sh
read -r -p "deSEC email: " EMAIL; read -r -s -p "deSEC password: " PW; echo
LOGIN=$(jq -n --arg e "$EMAIL" --arg p "$PW" '{email:$e,password:$p}' | curl -sS -X POST https://desec.io/api/v1/auth/login/ -H 'Content-Type: application/json' --data @- | jq -r .token)
unset PW
```

Set your values:

```sh
ZONE=acme-x7.example.com; IP=203.0.113.10
```

Define a helper that calls the API with the login token:

```sh
api() { curl -sS -H "Authorization: Token $LOGIN" -H 'Content-Type: application/json' "$@"; }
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

#### Where to keep the token

- **Password manager:** if you want a copy, keep it there.
- **No copy at all:** this is fine too. StartOS stores the token once you enter it in step 5, and if it's lost you simply create a new one.
- **Never** in a plain text file, a note, a chat or a screenshot.

### Step 3 (optional): check the lock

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

When you're done, clear the variables and close the window:

```powershell
Remove-Variable t, s, h, login, pw, email -ErrorAction SilentlyContinue; Clear-History
```

### Step 4: records at your domain's DNS host

Add these two records, next to the NS records from step 1 if you used a subdomain:

| Name | Type | Value |
|---|---|---|
| `_acme-challenge.example.com` | CNAME | `_acme-challenge.acme-x7.example.com` |
| `hs.example.com` | A | `203.0.113.10` |

Don't add the CAA record yet; it comes in step 7. Check both records once they're live:

```powershell
Resolve-DnsName _acme-challenge.example.com -Type CNAME -Server 1.1.1.1 | Select-Object NameHost
Resolve-DnsName hs.example.com -Type A -Server 1.1.1.1 | Select-Object IPAddress
```

On Linux or macOS: `dig +short CNAME _acme-challenge.example.com @1.1.1.1` and `dig +short A hs.example.com @1.1.1.1`.

### Step 5: configure the package in StartOS

1. **Certificate mode.** In **Headscale → Actions → Certificate mode**, set:
   - Mode: **Wildcard (DNS-01)**
   - DNS provider: `desec`
   - Certificate authority: **Let's Encrypt staging** (testing)
   - Credential 1: name `DESEC_TOKEN`, value: the token from step 2
   - No other credential is needed. In particular, `DESEC_PROPAGATION_TIMEOUT` has no effect: the package always waits a fixed 3 minutes (see step 4).
2. **Public domain.** On the **Control Server** interface, add `hs.example.com` as a public domain on your router (or StartTunnel) gateway. If asked for a certificate authority, choose **Local Root CA**: in this mode Headscale serves its own wildcard certificate, and StartOS only routes the connection.
3. **Primary URL.** Run **Set primary URL** and choose `https://hs.example.com`.
4. **Start and check.** Start Headscale and watch the **Certificate** health check. The first start takes about 4 minutes, and Headscale only starts once the certificate is there:
   - lego publishes the challenge record, then waits a fixed **3 minutes**;
   - Let's Encrypt then checks the record with your DNS host's servers and issues the certificate.

   The logs show lego's progress. lego doesn't check the record itself, because on StartOS it can't query outside nameservers directly and the server's resolver may hold an old value.

### Step 6: make it reachable

Forward TCP 443 on your router to your server's LAN address (or rely on StartTunnel). StartOS answers only names it serves; connections for any other name are refused.

Test from outside your network, for example a phone on mobile data. A staging certificate is not trusted by browsers or apps, which is expected; you'll switch to production next.

### Step 7: switch to production and pin the CA

1. **Production.** Run **Certificate mode** again and change the CA to **Let's Encrypt production**. Leave the credential fields empty to keep the stored token. Wait for the **Certificate** check to turn green.
2. **Check before pinning (optional step).** The CAA record below allows wildcard certificates for your domain **only** to your server. Skip it if anything else already gets a wildcard for this domain:
   - **Your website's host:** platforms such as Vercel or Netlify often serve your site with a wildcard certificate (`*.example.com`) and renew it themselves. Look at your site's certificate (browser padlock, or `openssl s_client -connect example.com:443 -servername example.com </dev/null | openssl x509 -noout -subject -ext subjectAltName`). If it lists `*.example.com`, pinning would block that host's renewals.
   - **Existing CAA records:** if your domain already has `issue` records (some hosts add their own), they also apply to wildcards until you add `issuewild`. Keep them, and keep `letsencrypt.org` among them.
3. **CAA line.** Run **Certificate status** and copy the suggested CAA record. It names your production ACME account; a reinstall creates a new account, so copy it again then.
4. **Add it.** Add the record at your domain's DNS host:

   ```
   example.com.  CAA  0 issuewild "letsencrypt.org; accounturi=https://acme-v02.api.letsencrypt.org/acme/acct/…; validationmethods=dns-01"
   ```

   - `issuewild` restricts **wildcard** certificates only. Normal certificates for your other names are unaffected.
   - Not every DNS host or plan allows CAA records; check yours.
   - To check it: `dig +short CAA example.com @1.1.1.1` on Linux or macOS, or an online DNS lookup tool. PowerShell's `Resolve-DnsName` can't query CAA records.
5. **Log in a device.** Create a user and an auth key with the package's actions, then log a device in with your server address as the login server.

### Maintenance

- **Renewal is automatic:** lego checks twice a day and renews when due; Headscale restarts briefly to load the new certificate. Each renewal uses the token, so it never hits the 120-day "unused" expiry.
- **Replace the token:** create a new one (step 2) and enter it in **Certificate mode**; then delete the old one:
  - in deSEC's web interface;
  - or log in again and run `DELETE https://desec.io/api/v1/auth/tokens/<id>/`.
- **Leaving wildcard mode:** switching back to the StartOS certificate erases the stored token from the server. Delete it at deSEC too.

### Troubleshooting

| Symptom | Likely cause |
|---|---|
| `domain_limit_exceeded` when creating the challenge zone | Your deSEC account already holds a domain, often your main domain added by mistake. Delete it at deSEC |
| "Domain registration under dedyn.io is currently suspended" | Use a subdomain of your own domain instead (step 1) |
| deSEC shows the challenge zone as "Delegated elsewhere" | The NS records at your DNS host are missing or still propagating. Check with step 1.4 |
| Let's Encrypt validation fails after the 3-minute wait (Headscale logs: wrong or missing TXT record, NXDOMAIN) | The CNAME or the NS delegation is missing or wrong: check them with steps 1.4 and 4. Rarely, a DNS host slower than 3 minutes; the package retries on its own |
| 403 from deSEC (Headscale logs) | The token's IP lock doesn't match your current public IP, or the policy names a different zone |
| 429 from deSEC (Headscale logs) | Rate limit (about 100 record changes per hour per zone); wait and retry |
| "Address" check fails in wildcard mode | The primary URL must be exactly one label under your domain, e.g. `hs.example.com`, not `a.b.example.com` |
| Production renewal refused after adding CAA | The CAA record names another account, such as the staging one; copy it again from **Certificate status** in production |
