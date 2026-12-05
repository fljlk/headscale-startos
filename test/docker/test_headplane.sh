#!/usr/bin/env bash
# Phase 4 / T4 + T5: Headplane as the package runs it, and failure paths.
set -uo pipefail
source ~/.nvm/nvm.sh >/dev/null
P="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$P/.work"
W=$P/.work/t-ui
HS=headscale/headscale@sha256:89c0e4af252427fbc5b36c06dd0cdfe7c0eec660005fd3a80fe3331d78f5568b
LG=goacme/lego@sha256:22961472b128731cb576368e2c5b4824f2a1f6811b00e58716d071bf011caff3
HPL=ghcr.io/tale/headplane@sha256:df325c86556b9485104931fad476364922a765f865a4a00e9af847ce45b0f04a
URL=https://hs.example.test

cleanup() { docker rm -f hs-headscale hs-headplane >/dev/null 2>&1; }
cleanup
docker run --rm -v "$P":/p alpine:3.20 rm -rf /p/.work/t-ui >/dev/null 2>&1
mkdir -p "$W/data"
node --experimental-strip-types --no-warnings "$P/gen_hs.ts" "$W/data" "$URL" startos
node --experimental-strip-types --no-warnings "$P/gen_hp.ts" "$W/data" "$URL" startos
docker run --rm -v "$W/data":/data --entrypoint sh $LG -c '
  set -e; mkdir -p /data/headscale /data/run
  chown -R 65532:65532 /data/headscale /data/run /data/headplane
  chmod 700 /data/headscale /data/run; chmod 600 /data/headplane/cookie_secret
  chmod 755 /data/config; chmod 644 /data/config/*.yaml /data/config/*.hujson'

docker run -d --name hs-headscale --user 65532 \
  -v "$W/data/config:/data/config:ro" -v "$W/data/headscale:/data/headscale" -v "$W/data/run:/data/run" \
  $HS -c /data/config/config.yaml serve >/dev/null
sleep 3
cli() { docker run --rm -v "$W/data":/data $HS -c /data/config/config.yaml "$@"; }
cli users create alice >/dev/null

echo "== T4 Headplane: UID 65532, own folder + read-only config.yaml, Headscale on loopback"
docker run -d --name hs-headplane --network container:hs-headscale --user 65532 \
  -e HEADPLANE_CONFIG_PATH=/data/headplane/config.yaml \
  -v "$W/data/headplane:/data/headplane" \
  -v "$W/data/config/config.yaml:/data/config/config.yaml:ro" $HPL >/dev/null
for i in $(seq 1 20); do
  docker run --rm --network container:hs-headscale curlimages/curl:8.11.1 -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/admin/healthz 2>/dev/null | grep -q 200 && break
  sleep 2
done
c() { docker run --rm --network container:hs-headscale curlimages/curl:8.11.1 -s "$@"; }
echo "healthz: $(c -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/admin/healthz)"
echo "login page: $(c -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/admin/login)"
KEY=$(cli apikeys create --expiration 30d | tr -d '\r\n')
echo "== login with a 30-day API key (as Create admin UI login key returns it)"
c -o /dev/null -D - -X POST --data-urlencode "api_key=$KEY" \
  -H "Origin: http://127.0.0.1:3000" http://127.0.0.1:3000/admin/login | grep -i -E "^HTTP|^location|^set-cookie" | sed -E 's/(set-cookie: [^=]+=)[^;]+/\1<redacted>/I'
echo "== login with a wrong key must fail"
c -o /dev/null -w "%{http_code}\n" -X POST --data-urlencode "api_key=hskey-api-wrongwrong-0000000000" \
  -H "Origin: http://127.0.0.1:3000" http://127.0.0.1:3000/admin/login
echo "== Headplane log (warnings/errors)"
docker logs hs-headplane 2>&1 | grep -i -E "warn|error|fail" | grep -v -i "deprecat" | tail -6
echo "== Headplane writes stay inside its folder"
docker run --rm -v "$W/data":/data alpine:3.20 sh -c 'ls -ln /data/headplane /data/headplane/data | sed "s/^/  /"'

echo "== T5a policy check rejects invalid HuJSON (Edit access policy path)"
printf '{ "grants": [ { "src": ["autogroup:member"], "dst": [ }\n' > "$W/bad.hujson"
docker run --rm -v "$W/data":/data -v "$W/bad.hujson:/tmp/bad.hujson:ro" $HS -c /data/config/config.yaml \
  policy check --file /tmp/bad.hujson 2>&1 | tail -1; echo "exit=${PIPESTATUS[0]}"
echo "== T5b policy check rejects an unknown user reference"
printf '{ "grants": [ { "src": ["nobody@"], "dst": ["autogroup:self"], "ip": ["*"] } ] }\n' > "$W/bad2.hujson"
docker run --rm -v "$W/data":/data -v "$W/bad2.hujson:/tmp/bad.hujson:ro" $HS -c /data/config/config.yaml \
  policy check --file /tmp/bad.hujson 2>&1 | tail -1; echo "exit=${PIPESTATUS[0]}"
echo "== T5c configtest catches a base_domain clash (defence behind the package validator)"
sed 's/base_domain: tailnet.internal/base_domain: example.test/' "$W/data/config/config.yaml" > "$W/clash.yaml"
docker run --rm --user 65532 -v "$W/clash.yaml:/data/config/config.yaml:ro" -v "$W/data/headscale:/data/headscale" -v "$W/data/run:/data/run" \
  $HS -c /data/config/config.yaml configtest 2>&1 | grep -E "FTL|ERR|base_domain" | tail -1; echo "exit=${PIPESTATUS[0]}"
cleanup
