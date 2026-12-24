import { selected } from '../fileModels/storage.json'
import { sdk } from '../sdk'
import { dependencies } from '../dependencies'
import { setInterfaces } from '../interfaces'
import { versionGraph } from '../versions'
import { actions, configure } from '../actions'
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
        reason:
          'Select download storage and create a password before starting Torlink.',
      })
  }),
)

export const uninit = sdk.setupUninit(versionGraph)
