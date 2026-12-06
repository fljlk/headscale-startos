# Headscale

Your devices pin the public address you choose in step 2 below. Changing it later means logging every device in again, so pick a name you will keep.

## Documentation

- [Headscale reference](https://github.com/juanfont/headscale/tree/main/docs/ref) — configuration, access policy, DNS, routes, tags and registration
- [Connecting clients](https://github.com/juanfont/headscale/tree/main/docs/usage) — how to point Tailscale apps at your Headscale server, per platform
- [Headplane features](https://github.com/tale/headplane/tree/main/docs/features) — the bundled admin web UI
- [lego DNS providers](https://go-acme.github.io/lego/dns/) — provider codes and credential names for the wildcard certificate mode

## What you get on StartOS

- **Control server:** your own Tailscale control server. Your Tailscale apps log in to it instead of Tailscale's.
- **Admin UI:** an optional web interface (Headplane), protected by a password from StartOS.
- **Actions:** every day-to-day admin task as a StartOS action, including adding users, creating one-time device keys, approving routes and editing the access policy.
- **Safe by default:** each person's devices can reach only their own devices until you change the access policy.
- **Optional wildcard certificate:** keeps your server's exact hostname out of public certificate logs.

## Getting set up

1. **Publish the control server.** On the **Control server** interface, add a public domain, for example `<label>.example.com`. Point that name at your server, and forward TCP port 443 on your router to your server (or use StartTunnel).
2. **Set the primary URL.** Run the **Set primary URL** task and choose the `https://` address of that domain.
3. **Optional: wildcard certificate.** By default StartOS provides the certificate, and your server's hostname then appears in public certificate logs. To keep it out, run **Certificate mode** and choose **Wildcard (DNS-01)**.
   - Enter your DNS provider's lego code (for example `cloudflare` or `desec`) and up to three credentials, such as `CF_DNS_API_TOKEN` and its value.
   - Start with the Let's Encrypt **staging** CA, and switch to production once it works.

   The [certificate guide](https://github.com/fljlk/headscale-startos/blob/master/docs/wildcard-certificate.md) compares the options. Its most private setup:
   - Hand a small challenge subdomain to deSEC, with a token that can write only that one record.
   - Add the CAA record shown by **Certificate status**.
4. **Start the service** and wait for the health checks to turn green. In wildcard mode, the first start takes about 4 minutes while the certificate is issued.
5. **Create a user** with **Create user**.
6. **Add a device:**
   - Run **Create auth key** for that user and copy the key. It is shown only once and is valid for one hour.
   - On the device, log in to Tailscale with your server's address as the login server, and use the key.

## Using Headscale

### Adding devices

Each new device needs its own key from **Create auth key**. A device that logs in without a key shows a page with an auth ID; enter that ID and the user name in **Register device**. **List devices** shows every device with its ID.

### Who can reach what

**Edit access policy** shows the current policy and checks your changes before applying them. A policy with a mistake is rejected, and the previous one stays active.

### Admin UI

1. Open the **Admin UI** interface. StartOS asks for the password shown by **Show admin UI password** (user name `admin`).
2. Headplane then asks for an API key: create one with **Create admin UI login key**.

Keep this interface private. If a key may have leaked, run **Expire all API keys**.

### Lost or stolen device

Run **Expire device** to log it out immediately, then **Delete device** to remove it.
