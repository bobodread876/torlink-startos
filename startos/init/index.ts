import { hasPassword } from '../utils'
import { selected } from '../fileModels/storage.json'
import { sdk } from '../sdk'
import { dependencies } from '../dependencies'
import { setInterfaces } from '../interfaces'
import { versionGraph } from '../versions'
import { actions, configure, passwordAction } from '../actions'
import { restoreInit } from '../backups'

export const init = sdk.setupInit(
  restoreInit,
  versionGraph,
  setInterfaces,
  actions,
  dependencies,
  sdk.setupOnInit(async (effects) => {
    if (!(await selected.const(effects)))
      await sdk.action.createOwnTask(effects, configure, 'critical', {
        reason: 'Choose a location for new downloads.',
      })
    if (!(await hasPassword()))
      await sdk.action.createOwnTask(effects, passwordAction, 'critical', {
        reason: 'Create your Torlink web password before starting the service.',
      })
  }),
)

export const uninit = sdk.setupUninit(versionGraph)
