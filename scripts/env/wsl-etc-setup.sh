#!/bin/bash
# One-off WSL setup for headscale-startos (Phase P, step 5 prep). Run as root:
#   wsl -d Ubuntu -u root --exec bash /home/<user>/wsl-etc-setup.sh
# - stops WSL from regenerating /etc/hosts, then
# - maps <server>.local to its LAN IP (needs a DHCP reservation on the router).
# Idempotent: reruns change nothing and keep the first backups.
set -euo pipefail

# Usage: SERVER_NAME=myserver SERVER_IP=192.0.2.10 bash wsl-etc-setup.sh
: "${SERVER_NAME:?set SERVER_NAME (without .local)}"
: "${SERVER_IP:?set SERVER_IP (the server LAN IP)}"

[ "$(id -u)" -eq 0 ] || { echo "Run as root: wsl -d Ubuntu -u root --exec bash $0" >&2; exit 1; }

stamp=20261125
for f in /etc/wsl.conf /etc/hosts; do
  [ -e "$f.bak-$stamp" ] || cp -p "$f" "$f.bak-$stamp"
done

if ! grep -q '^generateHosts' /etc/wsl.conf; then
  printf '\n[network]\ngenerateHosts=false\n' >> /etc/wsl.conf
fi

if ! grep -q "${SERVER_NAME}.local" /etc/hosts; then
  printf '\n# StartOS server (DHCP reservation on the router)\n%s\t%s.local\n' "$SERVER_IP" "$SERVER_NAME" >> /etc/hosts
fi

echo "=== /etc/wsl.conf ==="
cat /etc/wsl.conf
echo "=== /etc/hosts (last 3 lines) ==="
tail -n 3 /etc/hosts
echo "=== backups ==="
ls -l /etc/wsl.conf.bak-$stamp /etc/hosts.bak-$stamp
