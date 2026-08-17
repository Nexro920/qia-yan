import { session } from 'electron'
import type { SystemProxyResolver } from '../../domain/ports'

export function createElectronSystemProxyResolver(): SystemProxyResolver {
  return async (targetUrl: string) => session.defaultSession.resolveProxy(targetUrl)
}
