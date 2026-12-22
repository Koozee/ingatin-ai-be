import type { HttpContext } from '@adonisjs/core/http'
import { Types } from 'mongoose'
import Note from '#models/note'
import Reminder, { type ReminderDocument } from '#models/reminder'
import {
  createReminderValidator,
  listRemindersQueryValidator,
  updateReminderValidator,
} from '#validators/reminder_validator'

function serializeReminder(reminder: ReminderDocument) {
  return {
    id: reminder._id.toString(),
    userId: reminder.userId.toString(),
    noteId: reminder.noteId ? reminder.noteId.toString() : null,
    message: reminder.message,
    remindAt: reminder.remindAt,
    status: reminder.status,
    retryCount: reminder.retryCount,
    sentAt: reminder.sentAt,
    createdAt: reminder.createdAt,
    updatedAt: reminder.updatedAt,
  }
}

export default class RemindersController {
  async index({ authUser, request, response }: HttpContext) {
    const query = await request.validateUsing(listRemindersQueryValidator, {
      data: request.qs(),
    })

    const filter: Record<string, unknown> = {
      userId: authUser._id,
    }

    if (query.status) {
      filter.status = query.status
    }

    if (query.upcoming === true) {
      filter.remindAt = { $gte: new Date() }
      if (!query.status) {
        filter.status = 'pending'
      }
    }

    const reminders = await Reminder.find(filter).sort({ remindAt: 1 })

    return response.ok({
      data: reminders.map(serializeReminder),
    })
  }

  async store({ authUser, request, response }: HttpContext) {
    const payload = await request.validateUsing(createReminderValidator)

    if (payload.noteId) {
      const noteExists = await Note.exists({
        _id: payload.noteId,
        userId: authUser._id,
      })
      if (!noteExists) {
        return response.notFound({
          message: 'Catatan terkait tidak ditemukan',
        })
      }
    }

    const reminder = await Reminder.create({
      userId: authUser._id,
      noteId: payload.noteId ?? null,
      message: payload.message,
      remindAt: payload.remindAt.toJSDate(),
      status: 'pending',
      retryCount: 0,
      sentAt: null,
    })

    return response.created({
      data: serializeReminder(reminder),
    })
  }

  async update({ authUser, params, request, response }: HttpContext) {
    const reminderId = String(params.id ?? '')
    if (!Types.ObjectId.isValid(reminderId)) {
      return response.notFound({
        message: 'Pengingat tidak ditemukan',
      })
    }

    const payload = await request.validateUsing(updateReminderValidator)
    const reminder = await Reminder.findOne({
      _id: reminderId,
      userId: authUser._id,
    })

    if (!reminder) {
      return response.notFound({
        message: 'Pengingat tidak ditemukan',
      })
    }

    if (reminder.status === 'sent') {
      return response.badRequest({
        message: 'Pengingat yang sudah terkirim tidak dapat diubah',
      })
    }

    if (payload.message !== undefined) {
      reminder.message = payload.message
    }
    if (payload.remindAt !== undefined) {
      reminder.remindAt = payload.remindAt.toJSDate()
    }
    if (payload.status !== undefined) {
      reminder.status = payload.status
      if (payload.status === 'pending') {
        reminder.retryCount = 0
      }
    }

    await reminder.save()

    return response.ok({
      data: serializeReminder(reminder),
    })
  }

  async destroy({ authUser, params, response }: HttpContext) {
    const reminderId = String(params.id ?? '')
    if (!Types.ObjectId.isValid(reminderId)) {
      return response.notFound({
        message: 'Pengingat tidak ditemukan',
      })
    }

    const deleted = await Reminder.findOneAndDelete({
      _id: reminderId,
      userId: authUser._id,
    })

    if (!deleted) {
      return response.notFound({
        message: 'Pengingat tidak ditemukan',
      })
    }

    return response.ok({
      message: 'Pengingat berhasil dihapus',
    })
  }
}
