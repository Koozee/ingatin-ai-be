import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose'

export type ReminderStatus = 'pending' | 'processing' | 'sent' | 'failed' | 'cancelled'

export interface ReminderAttributes {
  userId: Types.ObjectId
  noteId: Types.ObjectId | null
  message: string
  remindAt: Date
  status: ReminderStatus
  retryCount: number
  sentAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export type ReminderDocument = HydratedDocument<ReminderAttributes>

const reminderSchema = new Schema<ReminderAttributes>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    noteId: {
      type: Schema.Types.ObjectId,
      ref: 'Note',
      default: null,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    remindAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'sent', 'failed', 'cancelled'],
      default: 'pending',
    },
    retryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    sentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
)

reminderSchema.index({ status: 1, remindAt: 1 }, { partialFilterExpression: { status: 'pending' } })
reminderSchema.index({ userId: 1, remindAt: 1 })

export const Reminder: Model<ReminderAttributes> =
  (mongoose.models.Reminder as Model<ReminderAttributes>) ||
  mongoose.model<ReminderAttributes>('Reminder', reminderSchema)

export default Reminder
