import { describe, expect, it } from 'vitest'
import { readCurrentClipboardPlainText } from './windows-clipboard-text'

describe('readCurrentClipboardPlainText', () => {
  it('returns only the current plain-text clipboard representation', () => {
    const result = readCurrentClipboardPlainText({
      availableFormats: () => ['text/plain', 'text/html'],
      readText: () => '对方说今天有点累'
    })
    expect(result).toBe('对方说今天有点累')
  })

  it('rejects empty and non-text clipboard content with clear errors', () => {
    expect(() => readCurrentClipboardPlainText({ availableFormats: () => ['image/png'], readText: () => '' })).toThrow('不是纯文本')
    expect(() => readCurrentClipboardPlainText({ availableFormats: () => ['text/plain'], readText: () => '   ' })).toThrow('文本为空')
  })
})
