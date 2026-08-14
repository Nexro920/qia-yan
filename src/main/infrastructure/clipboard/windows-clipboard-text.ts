export interface PlainTextClipboard {
  availableFormats(): string[]
  readText(): string
}

/**
 * Reads only the current system clipboard's plain-text representation. It does
 * not inspect application windows or any clipboard history provider.
 */
export function readCurrentClipboardPlainText(clipboard: PlainTextClipboard): string {
  const formats = clipboard.availableFormats()
  if (!formats.some((format) => format.toLowerCase() === 'text/plain')) {
    throw new Error('剪贴板当前不是纯文本。请先复制文字内容后再按快捷键。')
  }

  const text = clipboard.readText()
  if (!text.trim()) throw new Error('剪贴板中的文本为空。请先复制文字内容后再按快捷键。')
  return text
}
