import vine from '@vinejs/vine'
import type { FieldContext } from '@vinejs/vine/types'
import { Types } from 'mongoose'

const objectIdRule = vine.createRule((value: unknown, _options, field: FieldContext) => {
  if (typeof value !== 'string') {
    return
  }

  if (!Types.ObjectId.isValid(value)) {
    field.report('Format {{ field }} tidak valid', 'objectId.invalid', field)
  }
})

export const listRemindersQueryValidator = vine.create({
  status: vine.enum(['pending', 'processing', 'sent', 'failed', 'cancelled'] as const).optional(),
  upcoming: vine.boolean().optional(),
})

export const createReminderValidator = vine.create({
  message: vine.string().trim().minLength(1).maxLength(1000),
  remindAt: vine.date({ formats: { utc: true } }),
  noteId: vine.string().trim().use(objectIdRule()).nullable().optional(),
})

export const updateReminderValidator = vine.create({
  message: vine.string().trim().minLength(1).maxLength(1000).optional(),
  remindAt: vine.date({ formats: { utc: true } }).optional(),
  status: vine.enum(['pending', 'cancelled'] as const).optional(),
})
