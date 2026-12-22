/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),

  // Session
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory'] as const),

  // Database
  MONGODB_URI: Env.schema.string(),

  // Auth & Frontend
  JWT_SECRET: Env.schema.secret(),
  JWT_EXPIRES_IN: Env.schema.string(),
  FRONTEND_URL: Env.schema.string({ format: 'url', tld: false }),

  // AI Provider (Google Gemini)
  GEMINI_API_KEY: Env.schema.secret(),
  GEMINI_MODEL: Env.schema.string(),

  // WhatsApp Baileys
  WA_SESSION_DIR: Env.schema.string(),
  ENABLE_WA_BOT: Env.schema.boolean(),
})
