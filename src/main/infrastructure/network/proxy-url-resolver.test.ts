import { describe, expect, it } from 'vitest'
import { parseSystemProxyResult, resolveEffectiveProxy } from './proxy-url-resolver'
import type { NetworkProxySettings } from '../../../shared/contracts'

describe('proxy-url-resolver', () => {
  it('parses Windows proxy strings into request URLs', () => {
    expect(parseSystemProxyResult('DIRECT')).toBeUndefined()
    expect(parseSystemProxyResult('PROXY 127.0.0.1:7890')).toBe('http://127.0.0.1:7890')
    expect(parseSystemProxyResult('SOCKS 127.0.0.1:7891')).toBe('socks5://127.0.0.1:7891')
    expect(parseSystemProxyResult('PROXY 127.0.0.1:7890; DIRECT')).toBe('http://127.0.0.1:7890')
  })

  it('resolves manual, system, and direct proxy modes', async () => {
    const manual: NetworkProxySettings = { mode: 'manual', manualUrl: 'http://127.0.0.1:7890' }
    await expect(resolveEffectiveProxy(manual, async () => 'DIRECT')).resolves.toMatchObject({
      effectiveProxy: 'http://127.0.0.1:7890',
      source: 'manual'
    })

    const system: NetworkProxySettings = { mode: 'system', manualUrl: '' }
    await expect(resolveEffectiveProxy(system, async () => 'PROXY 127.0.0.1:7890')).resolves.toMatchObject({
      effectiveProxy: 'http://127.0.0.1:7890',
      source: 'system'
    })
    await expect(resolveEffectiveProxy(system, async () => 'DIRECT')).resolves.toMatchObject({
      source: 'system',
      effectiveProxy: undefined
    })

    const direct: NetworkProxySettings = { mode: 'direct', manualUrl: '' }
    await expect(resolveEffectiveProxy(direct, async () => 'PROXY 127.0.0.1:7890')).resolves.toMatchObject({
      source: 'direct',
      effectiveProxy: undefined
    })
  })
})
