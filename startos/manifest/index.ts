import { setupManifest } from '@start9labs/start-sdk'
import { long, short } from './i18n'

export const manifest = setupManifest({
  id: 'headscale',
  title: 'Headscale',
  license: 'BSD-3-Clause',
  packageRepo: 'https://github.com/fljlk/headscale-startos',
  upstreamRepo: 'https://github.com/juanfont/headscale',
  marketingUrl: 'https://headscale.net/',
  donationUrl: 'https://ko-fi.com/headscale',
  description: { short, long },
  // 'example-volume' is an arbitrary id — name volumes whatever suits the
  // service. It must match the volumeId mounted in startos/main.ts and the
  // volume backed up in startos/backups.ts.
  volumes: ['example-volume'],
  images: {
    // 'example-image' is an arbitrary id — it must match the imageId used in
    // startos/main.ts. TODO: replace the hello-world image with your service's
    // image — set dockerTag (or add a Dockerfile) and rename this key.
    'example-image': {
      source: { dockerTag: 'ghcr.io/start9labs/hello-world:2.0.0' },
      arch: ['x86_64', 'aarch64'],
    },
  },
})
