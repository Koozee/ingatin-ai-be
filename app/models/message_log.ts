import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose'

export type MessageDirection = 'inbound' | 'outbound'
export type MessageAiIntent = 'note' | 'reminder' | 'both' | 'query' | 'unknown'

export interface MessageLogAttributes {
  userId: Types.ObjectId
  waMessageId: string
  direction: MessageDirection
  rawText: string
  aiIntent: MessageAiIntent
  tokensUsed: number
  createdAt: Date
}

export type MessageLogDocument = HydratedDocument<MessageLogAttributes>

const messageLogSchema = new Schema<MessageLogAttributes>({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  waMessageId: {
    type: String,
    required: true,
    unique: true,
  },
  direction: {
    type: String,
    enum: ['inbound', 'outbound'],
    required: true,
  },
  rawText: {
    type: String,
    default: '',
  },
  aiIntent: {
    type: String,
    enum: ['note', 'reminder', 'both', 'query', 'unknown'],
    default: 'unknown',
  },
  tokensUsed: {
    type: Number,
    default: 0,
    min: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
})

messageLogSchema.index({ userId: 1, createdAt: -1 })
messageLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2592000 })

export const MessageLog: Model<MessageLogAttributes> =
  (mongoose.models.MessageLog as Model<MessageLogAttributes>) ||
  mongoose.model<MessageLogAttributes>('MessageLog', messageLogSchema)

export default MessageLog
