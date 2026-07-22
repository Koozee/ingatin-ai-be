import mongoose, { Schema, type Document, type Types } from 'mongoose'

export interface IAccessToken extends Document {
  userId: Types.ObjectId
  token: string
  name: string
  abilities: string[]
  lastUsedAt?: Date
  expiresAt?: Date
  createdAt: Date
  updatedAt: Date
}

const accessTokenSchema = new Schema<IAccessToken>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    token: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      default: 'default',
    },
    abilities: {
      type: [String],
      enum: ['user', 'admin'],
      default: ['user'],
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
)

export const AccessToken =
  (mongoose.models.AccessToken as mongoose.Model<IAccessToken>) ||
  mongoose.model<IAccessToken>('AccessToken', accessTokenSchema)

export default AccessToken
