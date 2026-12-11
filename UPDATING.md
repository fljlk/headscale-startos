# Updating the upstream version

Upstream is **Headscale**, the official `headscale/headscale` image. Two companion images ride along: **lego** (`goacme/lego`) and **Headplane** (`ghcr.io/tale/headplane`). Per Start9's guide, companions are refreshed alongside a release and never drive the package version.

**Where the pins live:**
- **`images/<image>.Dockerfile`** (`headscale`, `lego`, `headplane`). One `FROM name:tag@sha256:<multi-arch index digest>` line each. The manifest's `dockerTag` can't hold a digest ([ADR 0006](docs/adr/0006-image-pinning.md)).
- **`upstream.json`.** The same versions, read by the weekly **Upstream watch** workflow. `drivesPackageVersion` is `true` for Headscale only. A bump of the others is a revision, not a new upstream version.
- **`test/docker/*.sh`.** Per-arch (linux/amd64) digests for the Docker harness (step 4).
- **`startos/versions/current.ts`.** The package version.

## Headscale from a pinned commit (until 0.30.0)

Headscale is built from a commit of its main branch ([ADR 0013](docs/adr/0013-headscale-from-pinned-commit.md)), not pulled as a release image.

- **Bump the commit:** set `HEADSCALE_COMMIT` in `images/headscale.Dockerfile` and `commit` in `upstream.json`. Read Headscale's `CHANGELOG.md` between the two commits for the config, CLI and database, as for a minor upgrade (step 3 below). Check that `images/headscale-desec.patch` still applies (`git apply --check`), and drop it if upstream added deSEC. Then build that commit and run `headscale check config` on a config from `startos/lib/config.ts` and `headscale check policy` on the seeded policy. Raise the revision in `startos/versions/current.ts`, or the prerelease (`0.30.0-alpha.1`) when the database changed.
- **Bump the build images:** the Go and distroless digests in the same Dockerfile, with `crane digest <image>:<tag>`. The Go version must cover the `go` line of Headscale's `go.mod`.
- **When 0.30.0 is released:** go back to a one-line `FROM headscale/headscale:<version>@sha256:<index digest>` and follow the steps below; the version becomes `0.30.0:0`.

## Determining the upstream version

For Headscale, read the tag list rather than the "Latest" badge, and skip prereleases:

```sh
gh api repos/juanfont/headscale/tags --jq '.[].name' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head
```

Do the same for `go-acme/lego` and `tale/headplane`, and pin them only to releases at least 14 days old.

**Headscale must never skip a minor version** ([ADR 0007](docs/adr/0007-upgrade-one-minor-at-a-time.md)). If the package is on `0.N.x` and upstream is on `0.(N+2).y`, release the latest `0.(N+1).z` first.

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

4. **Refresh the harness pins** in `test/docker/`, for every image you bumped. They are the linux/amd64 digests, not the index digest:

   ```sh
   docker buildx imagetools inspect <image>:<tag> --raw | jq -r '.manifests[] | select(.platform.architecture=="amd64") | .digest'
   ```

   | Image | Scripts that pin it |
   |---|---|
   | Headscale | `test_clients.sh`, `test_headplane.sh` |
   | lego | `test_clients.sh`, `test_headplane.sh`, `test_lego.sh`, `test_reset.sh` |
   | Headplane | `test_headplane.sh` |

   `test_clients.sh` and `test_lego.sh` also pin test-only images (HAProxy, Tailscale, Pebble). They are not package dependencies; leave them unless a script breaks.

5. **Bump the package version** in `startos/versions/current.ts`. Start9's [versions guide](https://docs.start9.com/packaging/versions.html) has the rules; here is how they apply:
   - **Edit in place.** The current version has no data migration (empty `up`, `down: IMPOSSIBLE`), so keep the file, the `current` export and `startos/versions/index.ts` (`other: []`) as they are. Git history keeps the old release notes. If a release ever adds a migration, spin the version off into its own file first, as the guide describes.
   - **`version`:** a quoted string literal, `<headscale version>:<revision>`. A Headscale bump sets the new upstream version and resets the revision to `0`. A bump of lego or Headplane only keeps the upstream version and adds 1 to the revision.
   - **`releaseNotes`:** all five locales (`en_US`, `es_ES`, `de_DE`, `pl_PL`, `fr_FR`). Say what changed for users and link upstream's release notes. For a minor upgrade, recommend a StartOS backup first.

6. **Check and build:** run the [checks](CONTRIBUTING.md#checks), then `make`. Version numbers belong in the Dockerfiles, `upstream.json` and `current.ts`, never in `README.md` or `instructions.md`.

7. **Open the pull request** against `master`. The **Upstream watch** workflow opens issues labelled `upstream`. Create that label once in the repository (without it the issue is opened unlabelled), and reference the issue in the pull request so it closes on merge.
