import { defineConfig } from '@adonisjs/auth'
import { sessionGuard, sessionUserProvider } from '@adonisjs/auth/session'
import { tokensGuard, tokensUserProvider } from '@adonisjs/auth/access_tokens'
import type { InferAuthEvents, Authenticators, GuardContract } from '@adonisjs/auth/types'
import type { HttpContext } from '@adonisjs/core/http'
import type { IUser } from '#models/user'

const authConfig = defineConfig({
  default: 'api',

  guards: {
    api: tokensGuard({
      provider: tokensUserProvider({
        tokens: 'accessTokens',
        model: () => import('#models/user') as any,
      }),
    }),

    web: sessionGuard({
      useRememberMeTokens: false,
      provider: sessionUserProvider({
        model: () => import('#models/user') as any,
      }),
    }),
  },
})

export default authConfig

export interface MongooseGuard extends GuardContract<IUser> {
  user?: IUser
  getUserOrFail(): IUser
  authenticate(): Promise<IUser>
  authenticateUsing(): Promise<IUser>
}

export type MongooseGuardFactory = (ctx: HttpContext) => MongooseGuard

declare module '@adonisjs/auth/types' {
  export interface Authenticators extends Record<string, MongooseGuardFactory> {
    api: MongooseGuardFactory
    web: MongooseGuardFactory
  }
}

declare module '@adonisjs/core/types' {
  interface EventsList extends InferAuthEvents<Authenticators> {}
}
