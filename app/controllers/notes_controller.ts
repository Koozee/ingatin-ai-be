import type { HttpContext } from '@adonisjs/core/http'
import { Types } from 'mongoose'
import Note, { type NoteDocument } from '#models/note'
import Reminder from '#models/reminder'
import type { UserDocument } from '#models/user'
import {
  createNoteValidator,
  listNotesQueryValidator,
  updateNoteValidator,
} from '#validators/note_validator'

const CATEGORY_COLOR_PALETTE: readonly string[] = [
  '#2563EB',
  '#7C3AED',
  '#DB2777',
  '#0891B2',
  '#D97706',
  '#059669',
]

function normalizeTags(tags: string[]): string[] {
  const uniqueTags = new Set<string>()
  for (const tag of tags) {
    const normalized = tag.trim().replace(/^#+/, '').toLowerCase()
    if (normalized) {
      uniqueTags.add(normalized)
    }
  }
  return Array.from(uniqueTags)
}

function serializeNote(note: NoteDocument) {
  return {
    id: note._id.toString(),
    userId: note.userId.toString(),
    title: note.title,
    content: note.content,
    rawMessage: note.rawMessage,
    category: note.category,
    tags: note.tags,
    source: note.source,
    isArchived: note.isArchived,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  }
}

async function ensureUserCategory(user: UserDocument, categoryName: string): Promise<string> {
  const trimmed = categoryName.trim()
  const existing = user.categories.find(
    (category) => category.name.toLowerCase() === trimmed.toLowerCase()
  )
  if (existing) {
    return existing.name
  }

  const colorHex = CATEGORY_COLOR_PALETTE[user.categories.length % CATEGORY_COLOR_PALETTE.length]
  user.categories.push({ name: trimmed, colorHex })
  await user.save()
  return trimmed
}

export default class NotesController {
  async index({ authUser, request, response }: HttpContext) {
    const query = await request.validateUsing(listNotesQueryValidator, {
      data: request.qs(),
    })

    const page = query.page ?? 1
    const limit = query.limit ?? 20
    const filter: Record<string, unknown> = {
      userId: authUser._id,
      isArchived: query.archived ?? false,
    }

    if (query.category) {
      filter.category = query.category
    }

    if (query.search) {
      filter.$text = { $search: query.search }
    }

    const [notes, total] = await Promise.all([
      Note.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Note.countDocuments(filter),
    ])

    return response.ok({
      data: notes.map(serializeNote),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    })
  }

  async store({ authUser, request, response }: HttpContext) {
    const payload = await request.validateUsing(createNoteValidator)
    const category = await ensureUserCategory(authUser, payload.category ?? 'Pribadi')
    const tags = normalizeTags(payload.tags ?? [])

    const note = await Note.create({
      userId: authUser._id,
      title: payload.title,
      content: payload.content,
      rawMessage: '',
      category,
      tags,
      source: 'web',
      isArchived: false,
    })

    return response.created({
      data: serializeNote(note),
    })
  }

  async update({ authUser, params, request, response }: HttpContext) {
    const noteId = String(params.id ?? '')
    if (!Types.ObjectId.isValid(noteId)) {
      return response.notFound({
        message: 'Catatan tidak ditemukan',
      })
    }

    const payload = await request.validateUsing(updateNoteValidator)
    const updateData: Record<string, unknown> = {}

    if (payload.title !== undefined) {
      updateData.title = payload.title
    }
    if (payload.content !== undefined) {
      updateData.content = payload.content
    }
    if (payload.category !== undefined) {
      updateData.category = await ensureUserCategory(authUser, payload.category)
    }
    if (payload.tags !== undefined) {
      updateData.tags = normalizeTags(payload.tags)
    }
    if (payload.isArchived !== undefined) {
      updateData.isArchived = payload.isArchived
    }

    const note = await Note.findOneAndUpdate(
      { _id: noteId, userId: authUser._id },
      { $set: updateData },
      { returnDocument: 'after' }
    )

    if (!note) {
      return response.notFound({
        message: 'Catatan tidak ditemukan',
      })
    }

    return response.ok({
      data: serializeNote(note),
    })
  }

  async destroy({ authUser, params, response }: HttpContext) {
    const noteId = String(params.id ?? '')
    if (!Types.ObjectId.isValid(noteId)) {
      return response.notFound({
        message: 'Catatan tidak ditemukan',
      })
    }

    const deleted = await Note.findOneAndDelete({
      _id: noteId,
      userId: authUser._id,
    })

    if (!deleted) {
      return response.notFound({
        message: 'Catatan tidak ditemukan',
      })
    }

    await Reminder.updateMany(
      { userId: authUser._id, noteId: deleted._id },
      { $set: { noteId: null } }
    )

    return response.ok({
      message: 'Catatan berhasil dihapus',
    })
  }
}
