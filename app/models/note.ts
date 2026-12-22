import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose'

export type NoteSource = 'whatsapp' | 'web'

export interface NoteAttributes {
  userId: Types.ObjectId
  title: string
  content: string
  rawMessage: string
  category: string
  tags: string[]
  source: NoteSource
  isArchived: boolean
  createdAt: Date
  updatedAt: Date
}

export type NoteDocument = HydratedDocument<NoteAttributes>

const noteSchema = new Schema<NoteAttributes>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      required: true,
    },
    rawMessage: {
      type: String,
      default: '',
    },
    category: {
      type: String,
      default: 'Pribadi',
      trim: true,
      index: true,
    },
    tags: {
      type: [
        {
          type: String,
          lowercase: true,
          trim: true,
        },
      ],
      default: [],
    },
    source: {
      type: String,
      enum: ['whatsapp', 'web'],
      default: 'whatsapp',
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
)

noteSchema.index({ userId: 1, createdAt: -1 })
noteSchema.index({ title: 'text', content: 'text' })

export const Note: Model<NoteAttributes> =
  (mongoose.models.Note as Model<NoteAttributes>) ||
  mongoose.model<NoteAttributes>('Note', noteSchema)

export default Note
