import vine from '@vinejs/vine'
import type { FieldContext } from '@vinejs/vine/types'
import { DateTime } from 'luxon'

const validTimezoneRule = vine.createRule((value: unknown, _options, field: FieldContext) => {
  if (typeof value !== 'string') {
    return
  }

  if (!DateTime.now().setZone(value).isValid) {
    field.report('Zona waktu {{ field }} tidak valid', 'timezone.invalid', field)
  }
})

export const requestOtpValidator = vine.create({
  phoneNumber: vine.string().trim().minLength(8).maxLength(25),
})

export const verifyAuthValidator = vine.create({
  token: vine.string().trim().minLength(16).maxLength(256).optional(),
  phoneNumber: vine.string().trim().minLength(8).maxLength(25).optional(),
  otp: vine
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional(),
})

export const updateProfileValidator = vine.create({
  name: vine.string().trim().maxLength(100).optional(),
  timezone: vine.string().trim().minLength(1).maxLength(64).use(validTimezoneRule()).optional(),
})
