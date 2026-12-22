import logger from '@adonisjs/core/services/logger'
import type { Types } from 'mongoose'
import cron, { type ScheduledTask } from 'node-cron'
import Reminder, { type ReminderDocument } from '#models/reminder'
import User from '#models/user'
import DatabaseService from '#services/database_service'
import WhatsAppService from '#services/whatsapp_service'

export class ReminderSchedulerService {
  private static readonly cronExpression = '* * * * *'
  private static readonly maxRetryCount = 3
  private static task: ScheduledTask | null = null
  private static isProcessing = false
  private static isStopped = false

  static start(): void {
    if (this.task) {
      return
    }

    this.isStopped = false
    this.task = cron.schedule(
      this.cronExpression,
      () => {
        void this.processDueReminders()
      },
      {
        name: 'reminder-scheduler',
        noOverlap: true,
      }
    )

    logger.info('ReminderSchedulerService started')
  }

  static async stop(): Promise<void> {
    this.isStopped = true
    if (!this.task) {
      return
    }

    const activeTask = this.task
    this.task = null
    await activeTask.stop()
    await activeTask.destroy()

    logger.info('ReminderSchedulerService stopped')
  }

  static isRunning(): boolean {
    return this.task !== null
  }

  private static async deliverReminder(reminder: ReminderDocument): Promise<void> {
    const user = await User.findById(reminder.userId).select('phoneNumber')
    if (!user) {
      logger.warn(
        {
          reminderId: reminder._id.toString(),
          userId: reminder.userId.toString(),
        },
        'Skipping reminder delivery because user was not found'
      )
      await Reminder.updateOne(
        { _id: reminder._id },
        { $set: { status: 'failed', retryCount: this.maxRetryCount } }
      )
      return
    }

    try {
      await WhatsAppService.sendMessage(
        user.phoneNumber,
        `⏰ *Pengingat Ingatin.ai*\n\n${reminder.message}`
      )

      await Reminder.updateOne(
        { _id: reminder._id },
        { $set: { status: 'sent', sentAt: new Date() } }
      )

      logger.info(
        {
          reminderId: reminder._id.toString(),
          userId: reminder.userId.toString(),
        },
        'Reminder sent successfully'
      )
    } catch (error: unknown) {
      const nextRetryCount = reminder.retryCount + 1
      const nextStatus = nextRetryCount >= this.maxRetryCount ? 'failed' : 'pending'

      await Reminder.updateOne(
        { _id: reminder._id },
        { $set: { status: nextStatus, retryCount: nextRetryCount } }
      )

      logger.error(
        {
          err: error,
          reminderId: reminder._id.toString(),
          retryCount: nextRetryCount,
          nextStatus,
        },
        'Failed to send reminder via WhatsApp'
      )
    }
  }

  static async processDueReminders(): Promise<void> {
    if (this.isProcessing || this.isStopped || !DatabaseService.isConnected()) {
      return
    }

    this.isProcessing = true
    const attemptedIds: Types.ObjectId[] = []

    try {
      while (!this.isStopped) {
        const filter: {
          status: 'pending'
          remindAt: { $lte: Date }
          _id?: { $nin: Types.ObjectId[] }
        } = {
          status: 'pending',
          remindAt: { $lte: new Date() },
        }

        if (attemptedIds.length > 0) {
          filter._id = { $nin: attemptedIds }
        }

        const reminder = await Reminder.findOneAndUpdate(
          filter,
          { $set: { status: 'processing' } },
          { returnDocument: 'after', sort: { remindAt: 1 } }
        )

        if (!reminder) {
          break
        }

        attemptedIds.push(reminder._id)
        await this.deliverReminder(reminder)
      }
    } catch (error: unknown) {
      logger.error({ err: error }, 'Unexpected error while processing due reminders')
    } finally {
      this.isProcessing = false
    }
  }
}

export default ReminderSchedulerService
