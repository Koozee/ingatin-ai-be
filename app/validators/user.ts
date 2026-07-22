import vine from '@vinejs/vine'
import type { FieldContext } from '@vinejs/vine/types'
import User from '#models/user'

/**
 * Custom rule untuk mengecek keunikan email menggunakan Mongoose / MongoDB
 */
const uniqueEmailRule = vine.createRule(async (value: unknown, _, field: FieldContext) => {
  if (typeof value !== 'string') {
    return
  }
  const existingUser = await User.findOne({ email: value.toLowerCase().trim() })
  if (existingUser) {
    field.report('The email has already been taken', 'database.unique', field)
  }
})

/**
 * Shared rules for email and password.
 */
const email = () => vine.string().email().maxLength(254)
const password = () => vine.string().minLength(8).maxLength(32)

/**
 * Validator to use when performing self-signup
 */
export const signupValidator = vine.create({
  fullName: vine.string().nullable().optional(),
  email: email().use(uniqueEmailRule()),
  password: password(),
  passwordConfirmation: password().sameAs('password'),
})

/**
 * Validator to use before validating user credentials
 * during login
 */
export const loginValidator = vine.create({
  email: email(),
  password: vine.string(),
})
