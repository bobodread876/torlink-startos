import { sdk } from './sdk'
export const uiPort = 9161
export const stateMount = () =>
  sdk.Mounts.of().mountVolume({
    volume: sdk.volumes.state,
    subpath: null,
    mountpoint: '/state',
    readonly: false,
  })

// Older StartOS builds may omit the grant kind. Unknown is not a local disk.
export const supportedGrant = (v: { readonly: boolean; kind?: string }) =>
  v.readonly === false && (v.kind === 'disk' || v.kind === 'local')
