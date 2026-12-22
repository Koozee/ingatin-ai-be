import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import jwt from 'jsonwebtoken'
import { Types } from 'mongoose'
import User, { type UserDocument } from '#models/user'
import env from '#start/env'

export interface JwtTokenPayload {
  sub: string
  phoneNumber: string
}

declare module '@adonisjs/core/http' {
  interface HttpContext {
    authUser: UserDocument
  }
}

export default class JwtAuthMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const authHeader = ctx.request.header('authorization') ?? ''
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

    if (!token) {
      return ctx.response.unauthorized({
        message: 'Token autentikasi tidak ditemukan',
      })
    }

    let userId: string
    try {
      const decoded = jwt.verify(token, env.get('JWT_SECRET').release())
      if (typeof decoded !== 'object' || decoded === null || typeof decoded.sub !== 'string') {
        return ctx.response.unauthorized({
          message: 'Token tidak valid atau sudah kedaluwarsa',
        })
      }
      userId = decoded.sub
    } catch {
      return ctx.response.unauthorized({
        message: 'Token tidak valid atau sudah kedaluwarsa',
      })
    }

    if (!Types.ObjectId.isValid(userId)) {
      return ctx.response.unauthorized({
        message: 'Token tidak valid atau sudah kedaluwarsa',
      })
    }

    const user = await User.findById(userId)
    if (!user) {
      return ctx.response.unauthorized({
        message: 'Pengguna tidak ditemukan',
      })
    }

    ctx.authUser = user
    return next()
  }
}
