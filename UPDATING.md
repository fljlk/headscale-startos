# Updating the upstream version

Upstream is **Headscale**, the official `headscale/headscale` image. Two companion images ride along: **lego** (`goacme/lego`) and **Headplane** (`ghcr.io/tale/headplane`). Per Start9's guide, companions are refreshed alongside a release and never drive the package version.

**Where the pins live:**
- Each image is pinned in the `FROM` line of its one-line Dockerfile in `images/` (`headscale`, `lego`, `headplane`), written as `name:tag@sha256:<multi-arch index digest>`. A digest in the manifest's `dockerTag` doesn't work: pack fails with "image archive has no image for the requested platform".
- `upstream.json` records the same versions for the weekly **Upstream watch** workflow, which opens an issue when a newer stable release exists.

## Determining the upstream version

For Headscale, read the tag list rather than the "Latest" badge, and skip prereleases:

```sh
gh api repos/juanfont/headscale/tags --jq '.[].name' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head
```

Do the same for `go-acme/lego` and `tale/headplane`. Pin lego and Headplane only to releases at least 14 days old.

**Headscale must never skip a minor version.** If the package is on `0.N.x` and upstream is on `0.(N+2).y`, release the latest `0.(N+1).z` first.

## Applying the bump

1. **Resolve the index digest and check it is the same on both registries.** The tag must list `linux/amd64` and `linux/arm64`:

   ```sh
   docker buildx imagetools inspect headscale/headscale:<version>
   docker buildx imagetools inspect ghcr.io/juanfont/headscale:<version>   # same "Digest:" line
   ```

   Upstream Headscale tags carry no `v` prefix; lego's do.

2. **Edit the `FROM` line** in `images/<image>.Dockerfile`, and the version in `upstream.json`.
3. **Headscale bumps only:**
   - Re-check every key that `startos/lib/config.ts` writes against the new `config-example.yaml` and the changelog. A removed or renamed key can be fatal.
   - Check for any new listener, which must stay off or on loopback.
   - Update the version in `startos/versions/` (see Start9's versions guide).
4. **Build and test:**

   ```sh
   make
   npm test
   ```
