# Upstream Headscale, built from a pinned commit of its main branch (ADR 0013):
# no release image has node certificates (dns.certificates) yet. One patch on
# top, headscale-desec.patch: the deSEC DNS provider (libdns/desec), which
# upstream lacks. Same build as upstream's ko image: a static binary at
# /ko-app/headscale on distroless base-debian13, user 0. Base images pinned by
# multi-arch index digest (ADR 0006). Bump via UPDATING.md.
ARG HEADSCALE_COMMIT=fbb8d7ff1553bed7be2bb285fad42ac910f6b83c

# Cross-compiles on the build host: no emulation for the arm64 image.
FROM --platform=$BUILDPLATFORM golang:1.27-bookworm@sha256:d4287285014a0f2664e06158c254c19ac707abbdc2120e66cf6a5b6b6d29ed8f AS build
ARG HEADSCALE_COMMIT
ARG TARGETARCH
ENV GOTOOLCHAIN=local CGO_ENABLED=0
WORKDIR /src
COPY images/headscale-desec.patch /tmp/
RUN git init -q . \
 && git remote add origin https://github.com/juanfont/headscale.git \
 && git fetch -q --depth 1 origin "$HEADSCALE_COMMIT" \
 && git checkout -q FETCH_HEAD \
 && test "$(git rev-parse HEAD)" = "$HEADSCALE_COMMIT" \
 && git apply /tmp/headscale-desec.patch \
# Commit the patch: a dirty tree versions the binary "+dirty", which Headscale's
# database check no longer reads as a dev build, so it refuses the 0.29 database.
 && export GIT_AUTHOR_DATE="$(git log -1 --format=%cI)" GIT_COMMITTER_DATE="$(git log -1 --format=%cI)" \
 && git -c user.name=build -c user.email=build@localhost commit -q -am 'Add the deSEC DNS provider'
# The .git folder stays: Go stamps the commit into `headscale version`.
RUN GOOS=linux GOARCH=$TARGETARCH go build -mod=readonly -trimpath -o /out/headscale ./cmd/headscale

FROM gcr.io/distroless/base-debian13@sha256:923cd61432dc06a56a66d41059814c462411d341c2e5aec92f3f281667a6dd69
COPY --from=build /out/headscale /ko-app/headscale
ENV PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/ko-app
ENTRYPOINT ["/ko-app/headscale"]
