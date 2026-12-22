import { createHash, randomBytes } from 'node:crypto'
import logger from '@adonisjs/core/services/logger'
import { DateTime } from 'luxon'
import type { Types } from 'mongoose'
import AuthToken from '#models/auth_token'
import MessageLog from '#models/message_log'
import Note from '#models/note'
import Reminder from '#models/reminder'
import User, { normalizePhoneNumber, type UserDocument } from '#models/user'
import AiOrchestratorService from '#services/ai_orchestrator_service'
import WhatsAppService from '#services/whatsapp_service'
import env from '#start/env'

export interface IncomingWhatsAppMessage {
  waMessageId: string
  phoneNumber: string
  text: string
  pushName?: string
}

const CATEGORY_COLOR_PALETTE: readonly string[] = [
  '#2563EB',
  '#7C3AED',
  '#DB2777',
  '#0891B2',
  '#D97706',
  '#059669',
]

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11000
  )
}

function isLoginShortcut(text: string): boolean {
  const lowered = text.toLowerCase()
  return lowered === 'login' || lowered === '/login'
}

export class MessageProcessorService {
  private static processingMessageIds = new Set<string>()

  private static async findOrCreateUser(
    phoneNumber: string,
    pushName?: string
  ): Promise<UserDocument> {
    const existingUser = await User.findOne({ phoneNumber })
    if (existingUser) {
      return existingUser
    }

    try {
      return await User.create({
        phoneNumber,
        name: pushName?.trim() || '',
      })
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        const retriedUser = await User.findOne({ phoneNumber })
        if (retriedUser) {
          return retriedUser
        }
      }
      throw error
    }
  }

  private static async handleLoginShortcut(user: UserDocument): Promise<void> {
    const rawToken = randomBytes(32).toString('hex')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')
    const expiresAt = DateTime.utc().plus({ minutes: 15 }).toJSDate()

    await AuthToken.create({
      userId: user._id,
      tokenHash,
      expiresAt,
    })

    const frontendUrl = env.get('FRONTEND_URL').replace(/\/+$/, '')
    const magicLink = `${frontendUrl}/auth/verify?token=${rawToken}`

    await WhatsAppService.sendMessage(
      user.phoneNumber,
      [
        'Ini link login ke dashboard Ingatin.ai kamu:',
        magicLink,
        '',
        'Link ini berlaku selama 15 menit dan hanya dapat digunakan satu kali. Jangan bagikan ke siapa pun ya.',
      ].join('\n')
    )
  }

  static async handleIncomingMessage(payload: IncomingWhatsAppMessage): Promise<void> {
    const phoneNumber = normalizePhoneNumber(payload.phoneNumber)
    const trimmedText = payload.text.trim()

    if (!payload.waMessageId || !phoneNumber || !trimmedText) {
      return
    }

    if (this.processingMessageIds.has(payload.waMessageId)) {
      return
    }

    this.processingMessageIds.add(payload.waMessageId)
    try {
      const alreadyProcessed = await MessageLog.exists({ waMessageId: payload.waMessageId })
      if (alreadyProcessed) {
        logger.debug(
          { waMessageId: payload.waMessageId },
          'Skipping already processed WhatsApp message'
        )
        return
      }

      const user = await this.findOrCreateUser(phoneNumber, payload.pushName)

      if (isLoginShortcut(trimmedText)) {
        await this.handleLoginShortcut(user)
        return
      }

      const userZone = DateTime.now().setZone(user.timezone).isValid
        ? user.timezone
        : 'Asia/Jakarta'
      const nowInUserZone = DateTime.now().setZone(userZone)
      const startOfDayUtc = nowInUserZone.startOf('day').toUTC().toJSDate()

      const todayUsage = await MessageLog.countDocuments({
        userId: user._id,
        direction: 'inbound',
        createdAt: { $gte: startOfDayUtc },
      })

      if (todayUsage >= user.dailyAiLimit) {
        await WhatsAppService.sendMessage(
          user.phoneNumber,
          `Kuota harian AI kamu (${user.dailyAiLimit} pesan) sudah tercapai untuk hari ini. Kuota akan direset otomatis pukul 00:00 waktu lokal kamu (${userZone}).`
        )
        return
      }

      const aiResult = await AiOrchestratorService.processMessage({
        text: trimmedText,
        currentTime: nowInUserZone,
        timezone: userZone,
        categories: user.categories.map((category) => category.name),
      })

      if (!aiResult.isFallback) {
        let savedNoteId: Types.ObjectId | null = null

        if (aiResult.note) {
          const matchedCategory = user.categories.find(
            (category) => category.name.toLowerCase() === aiResult.note!.category.toLowerCase()
          )

          let resolvedCategoryName: string
          if (matchedCategory) {
            resolvedCategoryName = matchedCategory.name
          } else {
            resolvedCategoryName = aiResult.note.category
            const colorHex =
              CATEGORY_COLOR_PALETTE[user.categories.length % CATEGORY_COLOR_PALETTE.length]
            user.categories.push({ name: resolvedCategoryName, colorHex })
            await user.save()
          }

          const createdNote = await Note.create({
            userId: user._id,
            title: aiResult.note.title,
            content: aiResult.note.content,
            rawMessage: trimmedText,
            category: resolvedCategoryName,
            tags: aiResult.note.tags,
            source: 'whatsapp',
            isArchived: false,
          })

          savedNoteId = createdNote._id
        }

        if (aiResult.reminders.length > 0) {
          const reminderDocs = aiResult.reminders
            .map((item) => {
              const parsed = DateTime.fromISO(item.remindAt, { zone: userZone })
              if (!parsed.isValid) {
                return null
              }
              return {
                userId: user._id,
                noteId: savedNoteId,
                message: item.message,
                remindAt: parsed.toJSDate(),
                status: 'pending' as const,
                retryCount: 0,
                sentAt: null,
              }
            })
            .filter((item): item is NonNullable<typeof item> => item !== null)

          if (reminderDocs.length > 0) {
            await Reminder.insertMany(reminderDocs)
          }
        }

        try {
          await MessageLog.create({
            userId: user._id,
            waMessageId: payload.waMessageId,
            direction: 'inbound',
            rawText: trimmedText,
            aiIntent: aiResult.intent,
            tokensUsed: aiResult.tokensUsed,
          })
        } catch (error: unknown) {
          if (!isDuplicateKeyError(error)) {
            throw error
          }
        }
      }

      await WhatsAppService.sendMessage(user.phoneNumber, aiResult.replyMessage)
    } finally {
      this.processingMessageIds.delete(payload.waMessageId)
    }
  }
}

export default MessageProcessorService
