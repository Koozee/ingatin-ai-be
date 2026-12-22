import logger from '@adonisjs/core/services/logger'
import { GoogleGenAI, Type, type Schema } from '@google/genai'
import { DateTime } from 'luxon'
import type { MessageAiIntent } from '#models/message_log'
import env from '#start/env'

export type AiOrchestratorIntent = Extract<
  MessageAiIntent,
  'note' | 'reminder' | 'both' | 'unknown'
>

export interface AiNotePayload {
  title: string
  content: string
  category: string
  tags: string[]
}

export interface AiReminderPayload {
  message: string
  remindAt: string
}

export interface AiOrchestratorInput {
  text: string
  currentTime: DateTime
  timezone: string
  categories: string[]
}

export interface AiOrchestratorResult {
  intent: AiOrchestratorIntent
  note: AiNotePayload | null
  reminders: AiReminderPayload[]
  replyMessage: string
  tokensUsed: number
  isFallback: boolean
}

const DEFAULT_FALLBACK_REPLY =
  'Maaf, asisten AI sedang mengalami gangguan sementara. Silakan coba kirim ulang pesan kamu beberapa saat lagi ya.'

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    intent: {
      type: Type.STRING,
      enum: ['note', 'reminder', 'both', 'unknown'],
      description: 'Klasifikasi maksud pesan pengguna.',
    },
    note: {
      type: Type.OBJECT,
      nullable: true,
      description: 'Objek catatan terstruktur jika pesan berisi informasi yang perlu dicatat.',
      properties: {
        title: {
          type: Type.STRING,
          description: 'Judul singkat dan jelas untuk catatan.',
        },
        content: {
          type: Type.STRING,
          description: 'Isi lengkap catatan yang sudah dirapikan.',
        },
        category: {
          type: Type.STRING,
          description: 'Nama kategori yang paling sesuai untuk catatan.',
        },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Daftar tag relevan dalam huruf kecil tanpa tanda #.',
        },
      },
      required: ['title', 'content', 'category', 'tags'],
    },
    reminders: {
      type: Type.ARRAY,
      description:
        'Daftar pengingat terjadwal jika pengguna meminta diingatkan pada waktu tertentu.',
      items: {
        type: Type.OBJECT,
        properties: {
          message: {
            type: Type.STRING,
            description: 'Teks pengingat yang jelas dan ringkas.',
          },
          remindAt: {
            type: Type.STRING,
            description:
              'Waktu pengingat dalam format ISO 8601 lengkap beserta offset zona waktu pengguna.',
          },
        },
        required: ['message', 'remindAt'],
      },
    },
    replyMessage: {
      type: Type.STRING,
      description: 'Pesan balasan ramah, singkat, dan rapi dalam Bahasa Indonesia untuk WhatsApp.',
    },
  },
  required: ['intent', 'note', 'reminders', 'replyMessage'],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function buildSystemPrompt(currentTime: DateTime, timezone: string, categories: string[]): string {
  const isoNow = currentTime.toISO() ?? currentTime.toUTC().toISO() ?? ''
  const formattedLocal = currentTime.setLocale('id').toFormat('cccc, dd LLLL yyyy HH:mm')
  const categoryList =
    categories.length > 0 ? categories.join(', ') : 'Pekerjaan, Keuangan, Pribadi'

  return [
    'Kamu adalah Ingatin.ai, asisten produktivitas pribadi berbahasa Indonesia yang berjalan di WhatsApp.',
    'Tugasmu adalah memahami pesan santai pengguna dan mengembalikan JSON terstruktur sesuai schema.',
    '',
    'Konteks Waktu Saat Ini:',
    `- Waktu sekarang (ISO 8601): ${isoNow}`,
    `- Waktu lokal (${timezone}): ${formattedLocal}`,
    `- Zona waktu pengguna: ${timezone}`,
    '',
    `Daftar kategori pengguna yang tersedia: ${categoryList}`,
    '',
    'Aturan Wajib:',
    '1. Klasifikasi intent:',
    '   - "note": pesan hanya berisi catatan/informasi yang ingin disimpan tanpa jadwal pengingat.',
    '   - "reminder": pesan hanya meminta pengingat pada waktu tertentu.',
    '   - "both": pesan berisi catatan sekaligus permintaan pengingat.',
    '   - "unknown": pesan tidak jelas, hanya sapaan, atau tidak berisi catatan maupun pengingat.',
    '2. Untuk field "note":',
    '   - Isi null jika tidak ada catatan yang perlu disimpan.',
    '   - Pilih kategori yang paling cocok dari daftar kategori pengguna di atas.',
    '   - Jika tidak ada kategori yang cocok, usulkan satu nama kategori singkat dalam Bahasa Indonesia (atau gunakan "Pribadi").',
    '   - Isi "tags" dengan kata kunci huruf kecil tanpa spasi berlebihan dan tanpa simbol #.',
    '3. Untuk field "reminders":',
    '   - Konversi semua ekspresi waktu relatif (contoh: "besok jam 2 siang", "2 jam lagi", "jumat depan", "lusa sore", "minggu depan") ke format ISO 8601 lengkap dengan offset zona waktu pengguna (contoh: 2026-12-23T14:00:00+07:00).',
    '   - Jika pengguna hanya menyebut tanggal atau hari tanpa jam spesifik (contoh: "besok" atau "hari Senin"), gunakan default jam 09:00 waktu lokal pengguna.',
    '   - Jika tidak ada permintaan pengingat, kembalikan array kosong [].',
    '4. Untuk field "replyMessage":',
    '   - Gunakan Bahasa Indonesia yang ramah, singkat, jelas, dan rapi untuk dikirim lewat WhatsApp.',
    '   - Konfirmasi ringkasan catatan dan/atau jadwal pengingat yang berhasil dipahami.',
  ].join('\n')
}

function sanitizeNote(rawNote: unknown): AiNotePayload | null {
  if (!isRecord(rawNote)) {
    return null
  }

  const title = typeof rawNote.title === 'string' ? rawNote.title.trim() : ''
  const content = typeof rawNote.content === 'string' ? rawNote.content.trim() : ''
  if (!title || !content) {
    return null
  }

  const rawCategory = typeof rawNote.category === 'string' ? rawNote.category.trim() : ''
  const category = rawCategory || 'Pribadi'

  const tagSet = new Set<string>()
  if (Array.isArray(rawNote.tags)) {
    for (const rawTag of rawNote.tags) {
      if (typeof rawTag !== 'string') {
        continue
      }
      const normalized = rawTag.trim().replace(/^#+/, '').toLowerCase()
      if (normalized) {
        tagSet.add(normalized)
      }
    }
  }

  return {
    title,
    content,
    category,
    tags: Array.from(tagSet),
  }
}

function sanitizeReminders(rawReminders: unknown, timezone: string): AiReminderPayload[] {
  if (!Array.isArray(rawReminders)) {
    return []
  }

  const sanitized: AiReminderPayload[] = []
  for (const item of rawReminders) {
    if (!isRecord(item)) {
      continue
    }

    const message = typeof item.message === 'string' ? item.message.trim() : ''
    const remindAt = typeof item.remindAt === 'string' ? item.remindAt.trim() : ''
    if (!message || !remindAt) {
      continue
    }

    const parsedDate = DateTime.fromISO(remindAt, { zone: timezone })
    if (!parsedDate.isValid) {
      continue
    }

    sanitized.push({
      message,
      remindAt: parsedDate.toISO() ?? remindAt,
    })
  }

  return sanitized
}

function reconcileIntent(
  note: AiNotePayload | null,
  reminders: AiReminderPayload[]
): AiOrchestratorIntent {
  if (note && reminders.length > 0) {
    return 'both'
  }
  if (note) {
    return 'note'
  }
  if (reminders.length > 0) {
    return 'reminder'
  }
  return 'unknown'
}

export class AiOrchestratorService {
  private static client: GoogleGenAI | null = null

  private static getClient(): GoogleGenAI {
    if (!this.client) {
      this.client = new GoogleGenAI({
        apiKey: env.get('GEMINI_API_KEY').release(),
      })
    }
    return this.client
  }

  static async processMessage(input: AiOrchestratorInput): Promise<AiOrchestratorResult> {
    try {
      const zone = DateTime.now().setZone(input.timezone).isValid ? input.timezone : 'Asia/Jakarta'
      const currentTime = input.currentTime.isValid
        ? input.currentTime.setZone(zone)
        : DateTime.now().setZone(zone)
      const systemInstruction = buildSystemPrompt(currentTime, zone, input.categories)

      const response = await this.getClient().models.generateContent({
        model: env.get('GEMINI_MODEL'),
        contents: input.text,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.2,
        },
      })

      const rawText = response.text?.trim()
      if (!rawText) {
        throw new Error('Gemini API returned empty response text')
      }

      const parsed: unknown = JSON.parse(rawText)
      if (!isRecord(parsed)) {
        throw new Error('Gemini API returned non-object JSON payload')
      }

      const note = sanitizeNote(parsed.note)
      const reminders = sanitizeReminders(parsed.reminders, zone)
      const intent = reconcileIntent(note, reminders)
      const rawReply = typeof parsed.replyMessage === 'string' ? parsed.replyMessage.trim() : ''
      const replyMessage =
        rawReply ||
        (intent === 'unknown'
          ? 'Halo! Kirim catatan atau jadwal yang ingin diingatkan, contohnya: "Ingatkan aku bayar listrik besok jam 10 pagi".'
          : 'Sip, pesan kamu sudah aku proses!')
      const tokensUsed = response.usageMetadata?.totalTokenCount ?? 0

      return {
        intent,
        note,
        reminders,
        replyMessage,
        tokensUsed,
        isFallback: false,
      }
    } catch (error: unknown) {
      logger.error({ err: error }, 'AiOrchestratorService failed to process message')

      return {
        intent: 'unknown',
        note: null,
        reminders: [],
        replyMessage: DEFAULT_FALLBACK_REPLY,
        tokensUsed: 0,
        isFallback: true,
      }
    }
  }
}

export default AiOrchestratorService
