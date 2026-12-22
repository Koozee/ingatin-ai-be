/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import router from '@adonisjs/core/services/router'
import DatabaseService from '#services/database_service'
import ReminderSchedulerService from '#services/reminder_scheduler_service'
import WhatsAppService from '#services/whatsapp_service'
import env from '#start/env'
import { middleware } from '#start/kernel'

const AuthController = () => import('#controllers/auth_controller')
const NotesController = () => import('#controllers/notes_controller')
const RemindersController = () => import('#controllers/reminders_controller')
const CategoriesController = () => import('#controllers/categories_controller')

router.get('/', () => {
  return { status: 'ok', service: 'ingatin-ai-be' }
})

router
  .group(() => {
    router.get('health', ({ response }) => {
      const dbConnected = DatabaseService.isConnected()
      const payload = {
        status: dbConnected ? 'ok' : 'degraded',
        mongodb: {
          connected: dbConnected,
          status: DatabaseService.getStatus(),
        },
        whatsapp: {
          enabled: env.get('ENABLE_WA_BOT'),
          connected: WhatsAppService.isConnected(),
          status: WhatsAppService.getStatus(),
        },
        scheduler: {
          running: ReminderSchedulerService.isRunning(),
        },
      }

      return dbConnected ? response.ok(payload) : response.serviceUnavailable(payload)
    })

    router.post('auth/request-otp', [AuthController, 'requestOtp'])
    router.post('auth/verify', [AuthController, 'verify'])

    router
      .group(() => {
        router.get('me', [AuthController, 'me'])
        router.patch('me', [AuthController, 'updateMe'])

        router.get('notes', [NotesController, 'index'])
        router.post('notes', [NotesController, 'store'])
        router.patch('notes/:id', [NotesController, 'update'])
        router.delete('notes/:id', [NotesController, 'destroy'])

        router.get('reminders', [RemindersController, 'index'])
        router.post('reminders', [RemindersController, 'store'])
        router.patch('reminders/:id', [RemindersController, 'update'])
        router.delete('reminders/:id', [RemindersController, 'destroy'])

        router.post('categories', [CategoriesController, 'store'])
        router.delete('categories/:name', [CategoriesController, 'destroy'])
      })
      .use(middleware.jwtAuth())
  })
  .prefix('/api/v1')
