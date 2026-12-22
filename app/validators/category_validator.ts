import vine from '@vinejs/vine'

export const createCategoryValidator = vine.create({
  name: vine.string().trim().minLength(1).maxLength(40),
  colorHex: vine
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/),
})
