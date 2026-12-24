import { utils } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { selected, selection } from '../fileModels/storage.json'
import { supportedGrant, stateMount, hasPassword } from '../utils'

const form = sdk.InputSpec.of({
  id: sdk.Value.dynamicSelect(async ({ effects }) => {
    const current = await selected.const(effects)
    const values: Record<string, string> = {
      internal: 'Internal storage · private to Torlink',
    }
    const grants = await sdk.getSharedVolumes(effects).const()
    const eligible = grants.filter(supportedGrant)
    for (const v of eligible)
      values[v.id] =
        v.name + (v.kind === 'disk' ? ' · External drive' : ' · Local folder')
    if (current && !Object.hasOwn(values, current))
      values[current] =
        'Unavailable · reconnect or restore access before saving'
    const why = [
      !eligible.length ? 'No writable local shared volume is available.' : '',
      grants.some((v) => v.readonly)
        ? 'Read-only access cannot save downloads.'
        : '',
      grants.some((v) => !v.kind)
        ? 'This StartOS build did not report the drive type. Update StartOS to use it.'
        : '',
      'For an SSD, add a dedicated folder in Shared Volumes and give Torlink read and write access. Reopen this action to refresh. Network shares are unsupported.',
    ]
    return {
      name: 'Save new downloads to',
      description: why.filter(Boolean).join(' '),
      values,
      default: current ?? 'internal',
    }
  }),
})
export const configure = sdk.Action.withInput(
  'configure-storage',
  async () => ({
    name: 'Choose download storage',
    description:
      'Pick internal storage or a shared folder on a local drive. Your password stays the same.',
    warning:
      'Existing downloads stay on their original drive. Choose that drive again to resume them.',
    group: null,
    access: 'user',
    allowedStatuses: 'only-stopped',
    visibility: 'enabled',
  }),
  form,
  async ({ effects }) => ({
    id: (await selected.const(effects)) ?? 'internal',
  }),
  async ({ effects, input }) => {
    const id = input.id
    if (
      id !== 'internal' &&
      !(await sdk.getSharedVolumes(effects).once()).some(
        (v) => v.id === id && supportedGrant(v),
      )
    )
      throw Error(
        'Reconnect the local drive and grant Torlink read and write access in Shared Volumes.',
      )
    await selection.write(effects, { id })
    return {
      version: '1',
      title: 'Download storage saved',
      message: (await hasPassword())
        ? 'Your password is unchanged. Start Torlink to use this folder.'
        : 'Next, run Create or reset password.',
      result: null,
    }
  },
)
export const passwordAction = sdk.Action.withoutInput(
  'set-password',
  async () => ({
    name: 'Create or reset password',
    description:
      'Generate a private password for the Torlink web interface. Your download location stays the same.',
    warning: (await hasPassword())
      ? 'This replaces your current password. Copy the new one before closing.'
      : 'Copy the password before closing. It is only shown once.',
    group: null,
    access: 'user',
    allowedStatuses: 'only-stopped',
    visibility: 'enabled',
  }),
  async ({ effects }) => {
    const password = utils.getDefaultString({ charset: 'a-z,A-Z,0-9', len: 32 })
    await sdk.SubContainer.withTemp(
      effects,
      { imageId: 'torlink' },
      stateMount(),
      'credentials',
      async (service) => {
        await service.execFail(
          ['/usr/bin/node', '/app/setup.mjs', 'password'],
          { user: 'root', input: password },
        )
      },
    )
    return {
      version: '1',
      title: 'Torlink sign-in',
      message: (await selected.once())
        ? 'Save this password, then start Torlink and open Web Interface.'
        : 'Copy this password. Next, run Choose download storage.',
      result: {
        type: 'single',
        name: 'Password',
        description: null,
        value: password,
        masked: true,
        copyable: true,
        qr: false,
        launchable: false,
      },
    }
  },
)
export const actions = sdk.Actions.of()
  .addAction(configure)
  .addAction(passwordAction)
