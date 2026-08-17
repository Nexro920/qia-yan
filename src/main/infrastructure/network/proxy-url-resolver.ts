import type { NetworkProxySettings, NetworkProxyStatus } from '../../../shared/contracts'
import type { SystemProxyResolver } from '../../domain/ports'

const openAiTargetUrl = 'https://api.openai.com'

export function parseSystemProxyResult(resolved: string): string | undefined {
  const normalized = resolved.trim()
  if (!normalized || /^DIRECT$/i.test(normalized)) return undefined

  for (const entry of normalized.split(';')) {
    const trimmed = entry.trim()
    const proxyMatch = trimmed.match(/^PROXY\s+(\S+)/i)
    if (proxyMatch) return normalizeProxyUrl(proxyMatch[1])
    const socksMatch = trimmed.match(/^SOCKS(?:5)?\s+(\S+)/i)
    if (socksMatch) return normalizeProxyUrl(socksMatch[1], 'socks5')
  }

  return undefined
}

function normalizeProxyUrl(value: string, defaultScheme: 'http' | 'socks5' = 'http'): string {
  const trimmed = value.trim()
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed
  return `${defaultScheme}://${trimmed}`
}

export async function resolveEffectiveProxy(
  settings: NetworkProxySettings,
  resolveSystemProxy: SystemProxyResolver
): Promise<NetworkProxyStatus> {
  if (settings.mode === 'direct') {
    return { ...settings, source: 'direct' }
  }

  if (settings.mode === 'manual') {
    const manualUrl = settings.manualUrl.trim()
    return manualUrl
      ? { ...settings, effectiveProxy: manualUrl, source: 'manual' }
      : { ...settings, source: 'manual' }
  }

  const effectiveProxy = parseSystemProxyResult(await resolveSystemProxy(openAiTargetUrl))
  return effectiveProxy
    ? { ...settings, effectiveProxy, source: 'system' }
    : { ...settings, source: 'system' }
}

export async function resolveProxyUrlForRequest(
  settings: NetworkProxySettings,
  resolveSystemProxy: SystemProxyResolver
): Promise<string | undefined> {
  const status = await resolveEffectiveProxy(settings, resolveSystemProxy)
  return status.effectiveProxy
}
