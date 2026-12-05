#!/usr/bin/env bash
# Phase 4 / T3: lego DNS-01 wildcard issuance against Pebble, exactly as the
# package runs it (UID 65532, /data/acme only, package-built args and env file).
set -uo pipefail
source ~/.nvm/nvm.sh >/dev/null
P="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$P/.work"
NET=hs-test
LG=goacme/lego@sha256:22961472b128731cb576368e2c5b4824f2a1f6811b00e58716d071bf011caff3
PB=ghcr.io/letsencrypt/pebble@sha256:0c81f05db371f436c97fb894bd6d2ab8fc9c8e2ce40f8bef8a8e15941bcd75ef
CT=ghcr.io/letsencrypt/pebble-challtestsrv@sha256:0152c8cb506e2ecba2900ed47d23932e27e3e6575a7d2c8ef93c7719ee3dea4c
A=$P/.work/acme

cleanup() { docker rm -f pebble challtestsrv >/dev/null 2>&1; }
cleanup
docker network create $NET >/dev/null 2>&1 || true
docker run --rm -v "$P":/p alpine:3.20 rm -rf /p/.work/acme >/dev/null 2>&1
mkdir -p "$A"

docker run -d --name challtestsrv --network $NET $CT \
  -defaultIPv4 10.255.255.1 -defaultIPv6 "" -dnsserver :8053 -http01 "" -https01 "" -tlsalpn01 "" -doh "" -management :8055 >/dev/null
docker run -d --name pebble --network $NET -e PEBBLE_VA_NOSLEEP=1 -e PEBBLE_WFE_NONCEREJECT=0 $PB \
  -config /test/config/pebble-config.json -dnsserver challtestsrv:8053 >/dev/null
sleep 3
docker cp pebble:/test/certs/pebble.minica.pem "$A/pebble.minica.pem" >/dev/null

# Hook for lego's exec provider: publish/clear TXT via challtestsrv, and record
# what lego passed as TEST_SECRET (env-file parsing check).
cat > "$A/hook.sh" <<'EOF'
#!/bin/sh
case "$1" in
  present) wget -q -O- --post-data "{\"host\":\"$2\",\"value\":\"$3\"}" http://challtestsrv:8055/set-txt >/dev/null ;;
  cleanup) wget -q -O- --post-data "{\"host\":\"$2\"}" http://challtestsrv:8055/clear-txt >/dev/null ;;
esac
printf '%s' "$TEST_SECRET" > /data/acme/secret-seen
EOF
chmod 755 "$A/hook.sh"

SECRET='x$y z#q\end'
ARGS=$(node --experimental-strip-types --no-warnings "$P/lego_args.ts" "$A/provider.env" "$SECRET")
echo "provider.env as rendered:"; sed -E 's/(TEST_SECRET=).*/\1<test value>/' "$A/provider.env"

# Same ownership/mode the prepare oneshot applies.
docker run --rm -v "$A":/data/acme --entrypoint sh $LG -c \
  'mkdir -p /data/acme/lego && chown -R 65532:65532 /data/acme && chmod 700 /data/acme && chmod 600 /data/acme/provider.env && chmod 755 /data/acme/hook.sh'

run_lego() {
  # shellcheck disable=SC2046
  docker run --rm --network $NET --user 65532 -v "$A":/data/acme \
    -e LEGO_CA_CERTIFICATES=/data/acme/pebble.minica.pem \
    --entrypoint /lego $LG \
    $(node -e 'process.stdout.write(JSON.parse(process.argv[1]).slice(1).join("\n"))' "$ARGS" | tr '\n' ' ') \
    --dns.resolvers challtestsrv:8053 --dns.propagation.disable-ans 2>&1
}

echo "== first run (issue)"
run_lego | tail -4; echo "exit=${PIPESTATUS[0]}"
docker run --rm -v "$A":/a alpine:3.20 ls -ln /a/lego/certificates/ 2>&1 | sed 's/^/  /'
crt="$P/.work/wildcard-copy.crt"
docker run --rm -v "$A":/a alpine:3.20 cat /a/lego/certificates/wildcard.crt > "$crt"
node -e '
const { X509Certificate } = require("node:crypto"); const fs = require("node:fs");
const pem = fs.readFileSync(process.argv[1], "utf8");
const certs = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g);
const c = new X509Certificate(certs[0]);
console.log("  certs in bundle:", certs.length, "| SAN:", c.subjectAltName, "| validTo:", c.validTo);
' "$crt"
seen=$(docker run --rm -v "$A":/a alpine:3.20 cat /a/secret-seen 2>/dev/null)
if [ "$seen" = "$SECRET" ]; then echo "  env-file round trip: OK"; else echo "  env-file round trip: MISMATCH"; fi
m1=$(docker run --rm -v "$A":/a alpine:3.20 stat -c %Y /a/lego/certificates/wildcard.crt)

echo "== second run (must not renew)"
sleep 2
run_lego | tail -3; echo "exit=${PIPESTATUS[0]}"
m2=$(docker run --rm -v "$A":/a alpine:3.20 stat -c %Y /a/lego/certificates/wildcard.crt)
[ "$m1" = "$m2" ] && echo "  certificate unchanged: OK" || echo "  certificate was re-issued"

cleanup
