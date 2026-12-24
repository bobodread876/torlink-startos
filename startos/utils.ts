import { stat } from 'fs/promises'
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

// Version :0 already stores the salt and scrypt hash here. Inspect only
// metadata so upgrades and restored credentials need no new password.
export async function hasPassword() {
  try {
    const info = await stat(sdk.volumes.state.subpath('access'))
    return info.isFile() && info.size === 48
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw e
  }
}
