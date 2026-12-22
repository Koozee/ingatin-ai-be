import { mkdir } from 'node:fs/promises'
import logger from '@adonisjs/core/services/logger'
import {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeWASocket,
  useMultiFileAuthState,
  type UserFacingSocketConfig,
  type WAMessage,
  type WASocket,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import { normalizePhoneNumber } from '#models/user'
import MessageProcessorService from '#services/message_processor_service'
import env from '#start/env'

export type WhatsAppConnectionStatus = 'disconnected' | 'connecting' | 'qr_ready' | 'connected'

function extractDisconnectStatusCode(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('output' in error)) {
    return undefined
  }
  const output = (error as { output?: unknown }).output
  if (typeof output !== 'object' || output === null || !('statusCode' in output)) {
    return undefined
  }
  const statusCode = (output as { statusCode?: unknown }).statusCode
  return typeof statusCode === 'number' ? statusCode : undefined
}

function extractMessageText(message: WAMessage): string | null {
  let content = message.message
  let depth = 0

  while (content && depth < 5) {
    if (content.ephemeralMessage?.message) {
      content = content.ephemeralMessage.message
      depth += 1
      continue
    }
    if (content.viewOnceMessage?.message) {
      content = content.viewOnceMessage.message
      depth += 1
      continue
    }
    break
  }

  if (!content) {
    return null
  }

  const text = content.conversation ?? content.extendedTextMessage?.text ?? null
  if (!text) {
    return null
  }

  const trimmed = text.trim()
  return trimmed.length > 0 ? trimmed : null
}

function resolveSenderJid(message: WAMessage): string | null {
  const remoteJid = message.key.remoteJid
  if (!remoteJid) {
    return null
  }

  if (remoteJid.endsWith('@s.whatsapp.net')) {
    return remoteJid
  }

  if (remoteJid.endsWith('@lid') && message.key.remoteJidAlt?.endsWith('@s.whatsapp.net')) {
    return message.key.remoteJidAlt
  }

  return null
}

export class WhatsAppService {
  private static socket: WASocket | null = null
  private static status: WhatsAppConnectionStatus = 'disconnected'
  private static reconnectTimer: NodeJS.Timeout | null = null
  private static isShuttingDown = false
  private static isInitializing = false
  private static readonly reconnectDelayMs = 3000

  private static clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }

  private static scheduleReconnect(): void {
    if (this.isShuttingDown || this.reconnectTimer) {
      return
    }

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      void this.init().catch((error: unknown) => {
        logger.error({ err: error }, 'WhatsApp reconnect attempt failed')
        this.scheduleReconnect()
      })
    }, this.reconnectDelayMs)
  }

  static async init(): Promise<void> {
    if (this.isInitializing || this.socket) {
      return
    }

    this.isShuttingDown = false
    this.isInitializing = true
    this.status = 'connecting'

    try {
      const sessionDir = env.get('WA_SESSION_DIR')
      await mkdir(sessionDir, { recursive: true })

      const { state, saveCreds } = await useMultiFileAuthState(sessionDir)

      let version: [number, number, number] | undefined
      try {
        const latest = await fetchLatestBaileysVersion()
        version = latest.version
      } catch (error: unknown) {
        logger.warn({ err: error }, 'Failed to fetch latest Baileys version, using default')
      }

      const socket = makeWASocket({
        auth: state,
        ...(version ? { version } : {}),
        logger: pino({ level: 'silent' }) as unknown as NonNullable<
          UserFacingSocketConfig['logger']
        >,
        markOnlineOnConnect: false,
      })

      this.socket = socket

      socket.ev.on('creds.update', () => {
        void saveCreds().catch((error: unknown) => {
          logger.error({ err: error }, 'Failed to save WhatsApp credentials')
        })
      })

      socket.ev.on('connection.update', (update) => {
        if (update.qr) {
          this.status = 'qr_ready'
          logger.info('WhatsApp QR code received — scan with your WhatsApp app')
          qrcode.generate(update.qr, { small: true })
        }

        if (update.connection === 'open') {
          this.clearReconnectTimer()
          this.status = 'connected'
          logger.info('WhatsApp connection established')
        }

        if (update.connection === 'close') {
          if (this.socket === socket) {
            this.socket = null
          }
          this.status = 'disconnected'

          const statusCode = extractDisconnectStatusCode(update.lastDisconnect?.error)
          const shouldReconnect =
            !this.isShuttingDown &&
            statusCode !== DisconnectReason.loggedOut &&
            statusCode !== DisconnectReason.connectionReplaced

          logger.warn({ statusCode, shouldReconnect }, 'WhatsApp connection closed')

          if (shouldReconnect) {
            this.scheduleReconnect()
          } else if (statusCode === DisconnectReason.loggedOut) {
            logger.warn(
              { sessionDir },
              'WhatsApp session logged out — clear session directory and re-scan QR'
            )
          }
        }
      })

      socket.ev.on('messages.upsert', (event) => {
        if (event.type !== 'notify') {
          return
        }

        for (const msg of event.messages) {
          if (msg.key.fromMe === true || !msg.key.id || !msg.key.remoteJid) {
            continue
          }

          const remoteJid = msg.key.remoteJid
          if (
            remoteJid.endsWith('@g.us') ||
            remoteJid === 'status@broadcast' ||
            remoteJid.endsWith('@newsletter')
          ) {
            continue
          }

          const senderJid = resolveSenderJid(msg)
          if (!senderJid) {
            logger.warn(
              { remoteJid, waMessageId: msg.key.id },
              'Unable to resolve sender phone JID for incoming WhatsApp message'
            )
            continue
          }

          const text = extractMessageText(msg)
          if (!text) {
            continue
          }

          const phoneNumber = normalizePhoneNumber(senderJid)
          void MessageProcessorService.handleIncomingMessage({
            waMessageId: msg.key.id,
            phoneNumber,
            text,
            pushName: msg.pushName ?? undefined,
          }).catch((error: unknown) => {
            logger.error(
              { err: error, waMessageId: msg.key.id, phoneNumber },
              'Failed to process incoming WhatsApp message'
            )
          })
        }
      })
    } catch (error: unknown) {
      this.socket = null
      this.status = 'disconnected'
      logger.error({ err: error }, 'Failed to initialize WhatsAppService')
      throw error
    } finally {
      this.isInitializing = false
    }
  }

  static async disconnect(): Promise<void> {
    this.isShuttingDown = true
    this.clearReconnectTimer()

    const activeSocket = this.socket
    this.socket = null
    this.status = 'disconnected'

    if (activeSocket) {
      activeSocket.end(undefined)
      logger.info('WhatsApp connection closed gracefully')
    }
  }

  static async sendMessage(phoneNumber: string, text: string): Promise<void> {
    const normalized = normalizePhoneNumber(phoneNumber)
    if (!normalized) {
      throw new Error('Invalid phone number for WhatsApp message')
    }

    if (!this.socket || this.status !== 'connected') {
      throw new Error('WhatsApp socket is not connected')
    }

    const jid = `${normalized}@s.whatsapp.net`
    await this.socket.sendMessage(jid, { text })
  }

  static getStatus(): WhatsAppConnectionStatus {
    return this.status
  }

  static isConnected(): boolean {
    return this.status === 'connected' && this.socket !== null
  }
}

export default WhatsAppService
