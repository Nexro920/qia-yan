import { describe, expect, it } from 'vitest'
import { WindowsLocalScreenshotOcr } from './windows-local-screenshot-ocr'

describe('WindowsLocalScreenshotOcr', () => {
  it('returns normalized local text and marks oversized results as truncated', async () => {
    const ocr = new WindowsLocalScreenshotOcr(async () => ({ stdout: Buffer.from('\uFEFF第一行\r\n第二行') }))
    await expect(ocr.recognize('C:\\chat.png')).resolves.toMatchObject({ text: '第一行\n第二行', language: 'Windows 系统 OCR', truncated: false })

    const oversized = new WindowsLocalScreenshotOcr(async () => ({ stdout: Buffer.from('字'.repeat(6001)) }))
    await expect(oversized.recognize('C:\\chat.png')).resolves.toMatchObject({ text: '字'.repeat(6000), truncated: true })
  })

  it('maps empty and timeout OCR failures to actionable messages', async () => {
    const empty = new WindowsLocalScreenshotOcr(async () => ({ stdout: Buffer.from('  ') }))
    await expect(empty.recognize('C:\\chat.png')).rejects.toThrow('未能从截图中识别出文字')

    const timeout = new WindowsLocalScreenshotOcr(async () => { throw new Error('ETIMEDOUT') })
    await expect(timeout.recognize('C:\\chat.png')).rejects.toThrow('本地 OCR 超时')
  })
})
