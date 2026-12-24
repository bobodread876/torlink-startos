import { sdk } from './sdk'
export const uiPort = 9161
export const stateMount = () =>
  sdk.Mounts.of().mountVolume({
    volume: sdk.volumes.state,
    subpath: null,
    mountpoint: '/state',
    readonly: false,
  })
