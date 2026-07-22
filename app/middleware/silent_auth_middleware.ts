import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { errors } from '@adonisjs/auth'
import AccessToken from '#models/access_token'
import User, { type IUser } from '#models/user'

/**
 * Silent auth middleware untuk mengecek status login Mongoose / MongoDB tanpa melempar error.
 */
export default class SilentAuthMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const authHeader = ctx.request.header('authorization') || ''
    const tokenString = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null

    let authenticatedUser: IUser | null = null

    if (tokenString) {
      const tokenRecord = await AccessToken.findOne({ token: tokenString })
      if (tokenRecord && (!tokenRecord.expiresAt || tokenRecord.expiresAt >= new Date())) {
        const user = await User.findById(tokenRecord.userId)
        if (user) {
          user.currentAccessToken = {
            identifier: tokenRecord._id.toString(),
            token: tokenRecord.token,
            name: tokenRecord.name,
            abilities: tokenRecord.abilities,
          }
          authenticatedUser = user

          tokenRecord.lastUsedAt = new Date()
          tokenRecord.save().catch(() => {})
        }
      }
    }

    if (authenticatedUser) {
      ctx.auth = {
        ...ctx.auth,
        user: authenticatedUser,
        getUserOrFail(): IUser {
          return authenticatedUser!
        },
        check(): Promise<boolean> {
          return Promise.resolve(true)
        },
        authenticateUsing(): Promise<IUser> {
          return Promise.resolve(authenticatedUser!)
        },
      } as any
    } else {
      ctx.auth = {
        ...ctx.auth,
        user: undefined,
        getUserOrFail(): IUser {
          throw new errors.E_UNAUTHORIZED_ACCESS('Unauthorized access', { guardDriverName: 'api' })
        },
        check(): Promise<boolean> {
          return Promise.resolve(false)
        },
        authenticateUsing(): Promise<any> {
          throw new errors.E_UNAUTHORIZED_ACCESS('Unauthorized access', { guardDriverName: 'api' })
        },
      } as any
    }

    return next()
  }
}
