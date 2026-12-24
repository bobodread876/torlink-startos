import { utils } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
import { selected, selection } from '../fileModels/storage.json'
import { supportedGrant, stateMount } from '../utils'

const form = sdk.InputSpec.of({
  id: sdk.Value.dynamicSelect(async ({ effects }) => {
    const current = await selected.const(effects)
    const values: Record<string, string> = {
      internal: 'Internal · private package storage',
    }
    const grants = await sdk.getSharedVolumes(effects).const()
    for (const v of grants) {
      if (supportedGrant(v)) values[v.id] = v.name + ' · ' + v.kind
    }
    if (current && !Object.hasOwn(values, current))
      values[current] = 'Unavailable · reconnect before saving'
    return {
      name: 'Download volume',
      description: grants.some((v) => !v.kind)
        ? 'This StartOS build cannot identify some drives. Update StartOS to use them.'
        : 'Grant a dedicated local folder or attached drive in Shared Volumes. Existing files stay on their original volume.',
      values,
      default: current ?? 'internal',
    }
  }),
})
export const configure = sdk.Action.withInput(
  'configure-storage',
  async ({ effects }) => ({
    name: 'Set storage and password',
    description:
      'Select the destination and create a private sign-in password. Copy the new password before closing.',
    warning: (await selected.const(effects))
      ? 'Saving replaces your password. Your downloads will stay where they are.'
      : null,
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
      throw Error('Select a writable local volume.')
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
    await selection.write(effects, { id })
    return {
      version: '1',
      title: 'Torlink sign-in',
      message:
        'Save this password now. Start Torlink and open the HTTPS interface.',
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
export const actions = sdk.Actions.of().addAction(configure)
