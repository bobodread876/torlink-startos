import { setupManifest } from '@start9labs/start-sdk'
import { long, short } from './i18n'

export const manifest = setupManifest({
  id: 'torlink',
  title: 'Torlink',
  license: 'MIT',
  packageRepo: 'https://github.com/bobodread876/torlink-startos',
  upstreamRepo: 'https://git.bairon.dev/baairon/torlink',
  marketingUrl: 'https://github.com/baairon/torlink',
  donationUrl: null,
  description: { short, long },
  volumes: ['state', 'media', 'settings'],
  sharedVolumes: true,
  images: {
    torlink: { source: { dockerBuild: {} }, arch: ['x86_64', 'aarch64'] },
  },
})
