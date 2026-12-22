import { createHash, randomInt } from 'node:crypto'
import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import jwt, { type SignOptions } from 'jsonwebtoken'
import { DateTime } from 'luxon'
import AuthToken from '#models/auth_token'
import MessageLog from '#models/message_log'
import User, { normalizePhoneNumber, type UserDocument } from '#models/user'
import WhatsAppService from '#services/whatsapp_service'
import env from '#start/env'
import {
  requestOtpValidator,
  updateProfileValidator,
  verifyAuthValidator,
} from '#validators/auth_validator'

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11000
  )
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}

function hashOtp(phoneNumber: string, otp: string): string {
  return createHash('sha256').update(`otp:${phoneNumber}:${otp}`).digest('hex')
}

function serializeUser(user: UserDocument) {
  return {
    id: user._id.toString(),
    phoneNumber: user.phoneNumber,
    name: user.name,
    timezone: user.timezone,
    dailyAiLimit: user.dailyAiLimit,
    categories: user.categories,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

async function findOrCreateUser(phoneNumber: string): Promise<UserDocument> {
  const existingUser = await User.findOne({ phoneNumber })
  if (existingUser) {
    return existingUser
  }

  try {
    return await User.create({ phoneNumber })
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

export default class AuthController {
  async requestOtp({ request, response }: HttpContext) {
    const payload = await request.validateUsing(requestOtpValidator)
    const phoneNumber = normalizePhoneNumber(payload.phoneNumber)

    if (phoneNumber.length < 10 || phoneNumber.length > 15) {
      return response.unprocessableEntity({
        message: 'Format nomor WhatsApp tidak valid',
      })
    }

    const user = await findOrCreateUser(phoneNumber)
    const otp = randomInt(100000, 1000000).toString()
    const tokenHash = hashOtp(phoneNumber, otp)
    const expiresAt = DateTime.utc().plus({ minutes: 10 }).toJSDate()

    const authToken = await AuthToken.create({
      userId: user._id,
      tokenHash,
      expiresAt,
    })

    try {
      await WhatsAppService.sendMessage(
        user.phoneNumber,
        [
          `Kode OTP login Ingatin.ai kamu: *${otp}*`,
          '',
          'Kode ini berlaku selama 10 menit dan hanya dapat digunakan satu kali. Jangan bagikan kode ini kepada siapa pun.',
        ].join('\n')
      )
    } catch (error: unknown) {
      await AuthToken.deleteOne({ _id: authToken._id })
      logger.error({ err: error, phoneNumber }, 'Failed to send login OTP via WhatsApp')
      return response.serviceUnavailable({
        message: 'Gagal mengirim OTP ke WhatsApp. Pastikan bot WhatsApp aktif dan coba lagi.',
      })
    }

    return response.ok({
      message: 'Kode OTP berhasil dikirim ke WhatsApp Anda',
      expiresInSeconds: 600,
    })
  }

  async verify({ request, response }: HttpContext) {
    const payload = await request.validateUsing(verifyAuthValidator)
    let user: UserDocument | null = null

    if (payload.token) {
      const tokenHash = hashToken(payload.token)
      const consumedToken = await AuthToken.findOneAndUpdate(
        {
          tokenHash,
          usedAt: null,
          expiresAt: { $gt: new Date() },
        },
        { $set: { usedAt: new Date() } },
        { returnDocument: 'after' }
      )

      if (consumedToken) {
        user = await User.findById(consumedToken.userId)
      }
    } else if (payload.phoneNumber && payload.otp) {
      const phoneNumber = normalizePhoneNumber(payload.phoneNumber)
      const matchedUser = await User.findOne({ phoneNumber })

      if (matchedUser) {
        const tokenHash = hashOtp(phoneNumber, payload.otp)
        const consumedToken = await AuthToken.findOneAndUpdate(
          {
            userId: matchedUser._id,
            tokenHash,
            usedAt: null,
            expiresAt: { $gt: new Date() },
          },
          { $set: { usedAt: new Date() } },
          { returnDocument: 'after' }
        )

        if (consumedToken) {
          user = matchedUser
        }
      }
    } else {
      return response.unprocessableEntity({
        message: 'Sertakan token Magic Link atau pasangan phoneNumber dan otp',
      })
    }

    if (!user) {
      return response.unauthorized({
        message: 'Token atau OTP tidak valid atau sudah kedaluwarsa',
      })
    }

    const accessToken = jwt.sign(
      {
        sub: user._id.toString(),
        phoneNumber: user.phoneNumber,
      },
      env.get('JWT_SECRET').release(),
      {
        expiresIn: env.get('JWT_EXPIRES_IN') as SignOptions['expiresIn'],
      }
    )

    return response.ok({
      accessToken,
      user: serializeUser(user),
    })
  }

  async me({ authUser, response }: HttpContext) {
    const userZone = DateTime.now().setZone(authUser.timezone).isValid
      ? authUser.timezone
      : 'Asia/Jakarta'
    const startOfDayUtc = DateTime.now().setZone(userZone).startOf('day').toUTC().toJSDate()

    const usedToday = await MessageLog.countDocuments({
      userId: authUser._id,
      direction: 'inbound',
      createdAt: { $gte: startOfDayUtc },
    })

    return response.ok({
      user: serializeUser(authUser),
      quota: {
        usedToday,
        dailyLimit: authUser.dailyAiLimit,
        remainingToday: Math.max(0, authUser.dailyAiLimit - usedToday),
        timezone: userZone,
      },
    })
  }

  async updateMe({ authUser, request, response }: HttpContext) {
    const payload = await request.validateUsing(updateProfileValidator)

    if (payload.name !== undefined) {
      authUser.name = payload.name
    }

    if (payload.timezone !== undefined) {
      authUser.timezone = payload.timezone
    }

    await authUser.save()

    return response.ok({
      user: serializeUser(authUser),
    })
  }
}
