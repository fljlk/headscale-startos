#!/usr/bin/env bash
# F17: the certificate-reset wrapper removes exactly lego's four certificate
# files, then runs the wrapped command. Runs in the pinned lego image (its sh).
# Expected output: "lego-would-run", then "left: keep.txt".
set -uo pipefail
source ~/.nvm/nvm.sh >/dev/null
P="$(cd "$(dirname "$0")" && pwd)"
LG=goacme/lego@sha256:22961472b128731cb576368e2c5b4824f2a1f6811b00e58716d071bf011caff3
mapfile -d '' -t CMD < <(node --experimental-strip-types --no-warnings "$P/reset_args.ts" | node -e '
  let s = ""; process.stdin.on("data", d => s += d).on("end", () => {
    for (const a of JSON.parse(s)) process.stdout.write(a + "\0") })')
SETUP='mkdir -p /data/acme/lego/certificates && cd /data/acme/lego/certificates && touch wildcard.crt wildcard.issuer.crt wildcard.key wildcard.json keep.txt && cd /'
docker run --rm --entrypoint sh "$LG" -c "$SETUP"' && "$@" && echo "left: $(ls /data/acme/lego/certificates | tr "\n" " ")"' runner "${CMD[@]}"
