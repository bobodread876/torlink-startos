import { sdk } from './sdk'
import { uiPort } from './utils'
import { i18n } from './i18n'
export const setInterfaces = sdk.setupInterfaces(async ({ effects }) => {
  const host = await sdk.MultiHost.of(effects, 'web').bindPort(uiPort, {
    protocol: 'http',
    proxy: { addXForwardedHeaders: true },
  })
  const ui = sdk.createInterface(effects, {
    name: i18n('Web Interface'),
    id: 'ui',
    description: 'Sign in to Torlink over HTTPS.',
    type: 'ui',
    masked: false,
    schemeOverride: null,
    username: null,
    path: '',
    query: {},
  })
  return [await host.export([ui])]
})
