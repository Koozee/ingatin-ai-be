import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import { errors } from '@adonisjs/auth'
import AccessToken from '#models/access_token'
import User, { type IUser } from '#models/user'

/**
 * Auth middleware untuk Mongoose / MongoDB autentikasi token.
 */
export default class AuthMiddleware {
  async handle(
    ctx: HttpContext,
    next: NextFn,
    _options: {
      guards?: (keyof Authenticators)[]
    } = {}
  ) {
    const authHeader = ctx.request.header('authorization') || ''
    const tokenString = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null

    if (!tokenString) {
      throw new errors.E_UNAUTHORIZED_ACCESS('Unauthorized access', { guardDriverName: 'api' })
    }

    const tokenRecord = await AccessToken.findOne({ token: tokenString })
    if (!tokenRecord) {
      throw new errors.E_UNAUTHORIZED_ACCESS('Unauthorized access', { guardDriverName: 'api' })
    }

    if (tokenRecord.expiresAt && tokenRecord.expiresAt < new Date()) {
      await AccessToken.deleteOne({ _id: tokenRecord._id })
      throw new errors.E_UNAUTHORIZED_ACCESS('Token expired', { guardDriverName: 'api' })
    }

    const user = await User.findById(tokenRecord.userId)
    if (!user) {
      throw new errors.E_UNAUTHORIZED_ACCESS('User not found', { guardDriverName: 'api' })
    }

    user.currentAccessToken = {
      identifier: tokenRecord._id.toString(),
      token: tokenRecord.token,
      name: tokenRecord.name,
      abilities: tokenRecord.abilities,
    }

    tokenRecord.lastUsedAt = new Date()
    tokenRecord.save().catch(() => {})

    ctx.auth = {
      ...ctx.auth,
      user,
      getUserOrFail(): IUser {
        return user
      },
      check(): Promise<boolean> {
        return Promise.resolve(true)
      },
      authenticateUsing(): Promise<IUser> {
        return Promise.resolve(user)
      },
    } as any

    return next()
  }
}
