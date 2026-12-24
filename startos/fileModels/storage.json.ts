import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'
export const selection = FileHelper.json(
  { base: sdk.volumes.settings, subpath: 'storage.json' },
  z.object({ id: z.string().min(1).optional() }),
)
export const selected = selection.read((s) => s.id)
