declare module 'qrcode-terminal' {
  export interface QrCodeTerminalOptions {
    small?: boolean
  }

  export interface QrCodeTerminal {
    generate(
      input: string,
      opts?: QrCodeTerminalOptions | ((qrcode: string) => void),
      cb?: (qrcode: string) => void
    ): void
    setErrorLevel(error: 'L' | 'M' | 'Q' | 'H'): void
  }

  const qrcodeTerminal: QrCodeTerminal
  export default qrcodeTerminal
}
