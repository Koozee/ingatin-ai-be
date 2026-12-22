import logger from '@adonisjs/core/services/logger'
import type { ApplicationService } from '@adonisjs/core/types'
import DatabaseService from '#services/database_service'
import ReminderSchedulerService from '#services/reminder_scheduler_service'
import WhatsAppService from '#services/whatsapp_service'
import env from '#start/env'

export default class AppProvider {
  constructor(protected app: ApplicationService) {}

  async ready() {
    await DatabaseService.connect()

    if (this.app.getEnvironment() !== 'web') {
      return
    }

    if (env.get('ENABLE_WA_BOT')) {
      try {
        await WhatsAppService.init()
      } catch (error: unknown) {
        logger.error({ err: error }, 'WhatsAppService failed to initialize during app ready')
      }
    } else {
      logger.info('WhatsApp bot is disabled (ENABLE_WA_BOT=false)')
    }

    ReminderSchedulerService.start()
  }

  async shutdown() {
    await ReminderSchedulerService.stop()
    await WhatsAppService.disconnect()
    await DatabaseService.disconnect()
  }
}
