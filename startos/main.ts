import { i18n } from './i18n'
import { sdk } from './sdk'
import { stateMount, uiPort } from './utils'
import { selected } from './fileModels/storage.json'

export const main = sdk.setupMain(async ({ effects }) => {
  const id = await selected.const(effects)
  if (!id) throw Error('Run Set storage and password before starting Torlink.')
  const grants = await sdk.getSharedVolumes(effects).const()
  const grant = grants.find(
    (v) => v.id === id && !v.readonly && v.kind !== 'network',
  )
  if (id !== 'internal' && !grant)
    throw Error(
      'Restore write access to your original volume. No other disk will be used.',
    )
  const mounts = grant
    ? stateMount().mountSharedVolume({
        id: grant.id,
        mountpoint: '/media',
        readonly: false,
      })
    : stateMount().mountVolume({
        volume: sdk.volumes.media,
        subpath: null,
        mountpoint: '/media',
        readonly: false,
      })
  const service = sdk.SubContainer.of(
    effects,
    { imageId: 'torlink' },
    mounts,
    'torlink',
  )
  return sdk.Daemons.of(effects)
    .addOneshot('prepare', {
      subcontainer: service,
      exec: { command: ['/usr/bin/node', '/app/setup.mjs'], user: 'root' },
      requires: [],
    })
    .addDaemon('torlink', {
      subcontainer: service,
      exec: {
        command: [
          '/usr/bin/node',
          '--max-old-space-size=192',
          '/app/server.mjs',
        ],
        user: 'torlink',
        env: {
          TORLINK_VOLUME: id,
          TORLINK_LABEL: grant?.name ?? 'Internal storage',
        },
      },
      ready: {
        display: i18n('Web Interface'),
        fn: (signal) =>
          sdk.healthCheck.checkWebUrl(
            effects,
            `http://127.0.0.1:${uiPort}/health`,
            {
              signal,
              accept: (r) => r.ok && !r.redirected,
              successMessage: i18n('The web interface is ready'),
              errorMessage:
                'Check access to the selected drive and the Torlink folder.',
            },
          ),
      },
      requires: ['prepare'],
    })
})
