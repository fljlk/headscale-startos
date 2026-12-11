# Headscale

Headscale is your own Tailscale control server: your Tailscale apps log in to it instead of Tailscale's. Devices pin the public address you choose below, so pick a name you will keep.

## Documentation

- [Headscale reference](https://github.com/juanfont/headscale/tree/main/docs/ref) — configuration, access policy, DNS, routes, tags and registration
- [Connecting clients](https://github.com/juanfont/headscale/tree/main/docs/usage) — how to point Tailscale apps at your Headscale server, per platform
- [Headplane features](https://github.com/tale/headplane/tree/main/docs/features) — the bundled admin web UI
- [lego DNS providers](https://go-acme.github.io/lego/dns/) — provider codes and credential names for the wildcard certificate mode
- [Wildcard certificate guide](https://github.com/fljlk/headscale-startos/blob/master/docs/wildcard-certificate.md) — the three certificate modes compared, step by step

## What you get on StartOS

- **Control Server:** the address your Tailscale apps log in to.
- **Admin UI:** a web interface (Headplane), on by default, behind a password from StartOS. Run **Disable Admin UI** if you don't use it.
- **Actions:** every day-to-day task, such as adding users and devices, approving routes and editing the access policy.
- **Safe by default:** each user's devices reach only that user's own devices until you change the access policy.
- **Optional wildcard certificate:** keeps your server's exact hostname out of public certificate logs.

## Getting set up

1. **Choose the certificate mode (optional).** By default StartOS provides the certificate, and your hostname then appears in public certificate logs. To keep it out, run **Certificate Mode** first, choose **Wildcard (DNS-01)** and follow the [wildcard certificate guide](https://github.com/fljlk/headscale-startos/blob/master/docs/wildcard-certificate.md).
2. **Publish the Control Server.** On the **Control Server** interface, add a public domain, for example `hs.example.com`, and point it at your server. Forward TCP port 443 on your router to your server, or use StartTunnel.
3. **Set the primary URL.** Run the **Set Primary URL** task and choose the `https://` address of that domain.
4. **Start the service** and wait for the health checks to turn green.
5. **Create a user** with **Create User**, for example your first name.

**From inside your home network**, devices and the server itself reach Headscale through its public name. That needs NAT loopback (also called hairpinning) on your router, or StartTunnel.

## Connecting devices

Run **Create Auth Key** for the user, once per device. The key is shown once, and by default it is valid for one hour and works once. Then, on the device:

- **Android** (Tailscale app): settings menu → **Accounts** → ⋮ → **Use an alternate server** → enter your primary URL. Close any login page that opens. Then settings menu → **Accounts** → ⋮ → **Use an auth key** → paste the key.
- **iPhone and iPad** (Tailscale app): account icon → **Log in…** → options menu → **Use custom coordination server** → enter your primary URL. The login page then shows an auth ID: run **Register Device** with that ID and the user name. No auth key is needed.
- **Linux, macOS, Windows:** `tailscale up --login-server <primary URL> --auth-key <key>`.

Your existing Tailscale account stays in the app as another account, so you can switch back at any time. **List Devices** shows every device with its ID.

## Reaching your StartOS services over the tailnet

1. **Log the server in.** In the **Tailscale** service: **Log Out**, then **Sign In with Auth Key**, with a new auth key and your primary URL in **Login Server**. Use the **same user** as your devices: the default policy only lets a user's devices reach each other.
2. **Serve a service.** On any service's interface page, use **Serve On Tailscale**. Choose **HTTP** or **TCP** mode, or **HTTPS** once node certificates are on (below), and a different port for each service: the server has one tailnet name, so services are told apart by port. Your devices then reach it at that name and port, for example `http://startos.tailnet.internal:8081`.
3. **To go back to Tailscale:** in the Tailscale service, **Log Out**, then **Sign In** with **Login Server** left blank.

Traffic between your devices is encrypted by the tailnet itself, so HTTP mode is not sent in clear.

**HTTPS on the tailnet.** Some apps, such as password managers, refuse plain HTTP. Devices can get real certificates for their tailnet names:

1. **Use a public domain you control for MagicDNS.** In **DNS Settings**, set the base domain to a name under your domain, for example `ts.example.com`. It must not be your server's public address or a parent of it. Device names move under it, for example `startos.ts.example.com`.
2. **Turn on Node Certificates.** Switch **Enabled** on (left off, the action turns certificates off and discards what you entered), choose your DNS provider, and enter each setting as a name and a value, for example name `api_token` for Cloudflare or `token` for deSEC. If your provider's zone is above the base domain, enter it as **DNS Zone**, for example `example.com` for `ts.example.com`. The zone must be hosted at that provider: Headscale writes the record there and does not follow a CNAME. With the challenge zone from the [wildcard certificate guide](https://github.com/fljlk/headscale-startos/blob/master/docs/wildcard-certificate.md), put the base domain under it, for example `ts.acme-x7.example.com` with zone `acme-x7.example.com`. Use a token limited to that zone if your provider allows it. A deSEC token restricted by policy needs a TXT rule per device name, for example subname `_acme-challenge.startos.ts`: deSEC policies match names exactly, without wildcards. Headscale restarts; reconnect your devices (`tailscale up`) so they take their new names.
3. **Serve with HTTPS.** In **Serve On Tailscale**, choose **HTTPS**. The service is then at `https://startos.ts.example.com:<port>`, with a Let's Encrypt certificate. Its name appears in public certificate logs.

## Using Headscale

- **Who can reach what:** **Edit Access Policy** shows the policy and checks your changes before applying them. A policy with a mistake is rejected, and the previous one stays active. Subnet routes and exit nodes need **Approve Routes** and a rule in the policy.
- **DNS and key expiry:** **DNS Settings** changes the MagicDNS domain or forces resolvers on every device. **Device Key Expiry** requires periodic re-login (default: never).
- **Admin UI:** open the **Admin UI** interface. StartOS asks for user `admin` and the password from **Show Admin UI Password**; Headplane then asks for an API key from **Create Admin UI Login Key**. Keep this interface private: don't add a public domain to it. If a key may have leaked, run **Expire All API Keys**.
- **Lost or stolen device:** **Expire Device** logs it out at once; **Delete Device** removes it.
- **Removing a user:** delete their devices first; Headscale refuses to delete a user who still has devices.

**Outbound connections.** Headscale downloads Tailscale's relay (DERP) map, and devices that can't connect directly relay through Tailscale's public relays. In wildcard mode, lego also contacts Let's Encrypt and your DNS provider. If you publish through StartTunnel, route outbound traffic through the tunnel too, so these connections leave from the same address.

## FAQ

- **A device can't log in.** Check, in order: the **Address** and **Control Server** checks are green; port 443 reaches the server from outside (test on mobile data); in wildcard mode, the CA is production; the auth key hasn't expired or been used.
- **The server's Tailscale service can't log in, but my phone can.** Your router likely lacks NAT loopback (see Getting set up). Enable it, or use StartTunnel.
- **My phone is connected but can't reach a served service.** The server and the phone must belong to the same user, unless you changed the policy. Check with **List Devices**.
- **A device dropped off after a while.** Its key expired (**Device Key Expiry**). Log it in again with a new auth key.
- **Can I change the public address later?** Yes, with **Set Primary URL**, but every device must log in again.
- **After reinstalling, Headscale waits for Set Primary URL.** Uninstalling removes the **Control Server**'s public domain, even when the data is kept. Add it again (in wildcard mode, as **Self signed**, not Let's Encrypt), then run **Set Primary URL** if it's still asked for. Devices reconnect on their own.
- **What's in a backup?** Everything, including the server identity, so devices keep working after a restore. StartOS encrypts backups.
- **How do I rotate secrets?** **Rotate Admin UI Password**; **Expire All API Keys**; for the DNS credential, enter a new one in **Certificate Mode** or **Node Certificates**.
