import vine from '@vinejs/vine'

export const listNotesQueryValidator = vine.create({
  category: vine.string().trim().maxLength(50).optional(),
  search: vine.string().trim().maxLength(120).optional(),
  archived: vine.boolean().optional(),
  page: vine.number().min(1).withoutDecimals().optional(),
  limit: vine.number().min(1).max(100).withoutDecimals().optional(),
})

export const createNoteValidator = vine.create({
  title: vine.string().trim().minLength(1).maxLength(200),
  content: vine.string().trim().minLength(1).maxLength(10000),
  category: vine.string().trim().minLength(1).maxLength(50).optional(),
  tags: vine.array(vine.string().trim().minLength(1).maxLength(40)).maxLength(20).optional(),
})

export const updateNoteValidator = vine.create({
  title: vine.string().trim().minLength(1).maxLength(200).optional(),
  content: vine.string().trim().minLength(1).maxLength(10000).optional(),
  category: vine.string().trim().minLength(1).maxLength(50).optional(),
  tags: vine.array(vine.string().trim().minLength(1).maxLength(40)).maxLength(20).optional(),
  isArchived: vine.boolean().optional(),
})
