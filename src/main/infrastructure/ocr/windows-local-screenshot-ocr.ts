import { execFile as execFileCallback } from 'node:child_process'
import { promisify } from 'node:util'
import type { LocalOcrResult } from '../../../shared/contracts'
import type { LocalScreenshotOcr } from '../../domain/ports'

const execFile = promisify(execFileCallback)
const maxRecognizedCharacters = 6000
type CommandRunner = (imagePath: string) => Promise<{ stdout: string | Buffer }>

// Windows 10+ ships Windows.Media.Ocr. This script runs locally through the
// Windows Runtime and receives only a path selected by the user in QiaYan.
const script = String.raw`
$ErrorActionPreference = 'Stop'
$OutputEncoding = [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]

function Await-WinRtOperation([object]$operation, [type]$resultType) {
  $method = [System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetParameters().Count -eq 1 } |
    Select-Object -First 1
  if ($null -eq $method) { throw 'Windows Runtime task bridge is unavailable.' }
  $task = $method.MakeGenericMethod($resultType).Invoke($null, @($operation))
  return $task.GetAwaiter().GetResult()
}

$path = $args[0]
$file = Await-WinRtOperation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
$stream = Await-WinRtOperation ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await-WinRtOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await-WinRtOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) {
  $available = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages
  $chinese = $available | Where-Object { $_.LanguageTag -match '^zh-Hans' } | Select-Object -First 1
  $fallback = $chinese
  if ($null -eq $fallback) { $fallback = $available | Select-Object -First 1 }
  if ($null -ne $fallback) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($fallback) }
}
if ($null -eq $engine) { throw 'No Windows OCR language is available.' }
$result = Await-WinRtOperation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$result.Text
`

export class WindowsLocalScreenshotOcr implements LocalScreenshotOcr {
  constructor(private readonly runCommand: CommandRunner = async (imagePath) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script, imagePath], {
    windowsHide: true,
    timeout: 20_000,
    maxBuffer: 512 * 1024,
    encoding: 'buffer'
  })) {}

  async recognize(imagePath: string): Promise<LocalOcrResult> {
    try {
      const { stdout } = await this.runCommand(imagePath)
      const recognized = Buffer.from(stdout).toString('utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim()
      if (!recognized) throw new Error('empty-ocr-result')
      return { text: recognized.slice(0, maxRecognizedCharacters), language: 'Windows 系统 OCR', truncated: recognized.length > maxRecognizedCharacters }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      if (message === 'empty-ocr-result') throw new Error('未能从截图中识别出文字，请换一张更清晰的截图或改为粘贴文本。')
      if (/timed out|ETIMEDOUT/i.test(message)) throw new Error('本地 OCR 超时，请换一张更小或更清晰的截图后重试。')
      if (/No Windows OCR language/i.test(message)) throw new Error('Windows 未安装可用的 OCR 语言。请在 Windows 设置中安装中文（简体）OCR 语言包后重试。')
      throw new Error('本地 OCR 无法处理这张图片。请使用 PNG、JPG、JPEG 或 BMP 截图，并确保图片未损坏。')
    }
  }
}
