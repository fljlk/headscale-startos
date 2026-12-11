import { setupManifest } from '@start9labs/start-sdk'
import { long, short } from './i18n'

// Every image is upstream's, unmodified, pinned by multi-arch index digest in a
// one-line Dockerfile (ADR 0006). A digest in `dockerTag` is rejected at pack
// time ("image archive has no image for the requested platform"), so the pin
// lives in each Dockerfile's FROM line instead.
export const manifest = setupManifest({
  id: 'headscale',
  title: 'Headscale',
  license: 'BSD-3-Clause',
  packageRepo: 'https://github.com/fljlk/headscale-startos',
  upstreamRepo: 'https://github.com/juanfont/headscale',
  marketingUrl: 'https://headscale.net/',
  donationUrl: 'https://ko-fi.com/headscale',
  description: { short, long },
  volumes: ['main', 'startos'],
  images: {
    headscale: {
      // workdir: the build context is the repository root, for the patch.
      source: {
        dockerBuild: {
          dockerfile: './images/headscale.Dockerfile',
          workdir: '.',
        },
      },
      arch: ['x86_64', 'aarch64'],
    },
    lego: {
      source: { dockerBuild: { dockerfile: './images/lego.Dockerfile' } },
      arch: ['x86_64', 'aarch64'],
    },
    headplane: {
      source: { dockerBuild: { dockerfile: './images/headplane.Dockerfile' } },
      arch: ['x86_64', 'aarch64'],
    },
  },
})
