import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose'

export interface AuthTokenAttributes {
  userId: Types.ObjectId
  tokenHash: string
  expiresAt: Date
  usedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export type AuthTokenDocument = HydratedDocument<AuthTokenAttributes>

const authTokenSchema = new Schema<AuthTokenAttributes>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        Reflect.deleteProperty(ret, 'tokenHash')
        return ret
      },
    },
    toObject: {
      transform: (_doc, ret: Record<string, unknown>) => {
        Reflect.deleteProperty(ret, 'tokenHash')
        return ret
      },
    },
  }
)

authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const AuthToken: Model<AuthTokenAttributes> =
  (mongoose.models.AuthToken as Model<AuthTokenAttributes>) ||
  mongoose.model<AuthTokenAttributes>('AuthToken', authTokenSchema)

export default AuthToken
