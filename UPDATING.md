# Updating the upstream version

Upstream is **Headscale**, the official `headscale/headscale` image, pinned by digest. Two companion images ride along: **lego** (`goacme/lego`) and **Headplane** (`ghcr.io/tale/headplane`). Per Start9's guide, they are refreshed alongside a release and never drive the package version.

All pins live in `startos/manifest/index.ts`, in the `images.*.source.dockerTag` fields, written as `name:tag@sha256:<index digest>`. The weekly **Upstream watch** workflow opens an issue when one of them has a newer stable release.

## Determining the upstream version

For Headscale, read the tag list rather than the "Latest" badge, and skip prereleases:

```sh
gh api repos/juanfont/headscale/tags --jq '.[].name' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head
```

Do the same for `go-acme/lego` and `tale/headplane`. Pin lego and Headplane only to releases at least 14 days old.

**Headscale must never skip a minor version.** If the package is on `0.N.x` and upstream is on `0.(N+2).y`, release the latest `0.(N+1).z` first.

## Applying the bump

1. **Resolve the digests and confirm that the artifact exists for both architectures:**

   ```sh
   docker buildx imagetools inspect headscale/headscale:<version>
   docker buildx imagetools inspect ghcr.io/juanfont/headscale:<version>   # must show the same index digest
   ```

2. **Edit `dockerTag`** in `startos/manifest/index.ts` to `headscale/headscale:<version>@sha256:<index digest>`. Upstream tags carry no `v` prefix.
3. **Re-check every config key the package writes** (`startos/fileModels/`) against the new `config-example.yaml` and changelog. Also check for any new listener, which must stay off or on loopback.
4. **Update the package version** in `startos/versions/` (see Start9's versions guide), then build with `make` and run `npm test`.
