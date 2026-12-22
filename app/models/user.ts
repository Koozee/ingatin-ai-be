import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose'

export interface UserCategory {
  name: string
  colorHex: string
}

export const DEFAULT_USER_CATEGORIES: readonly UserCategory[] = [
  { name: 'Pekerjaan', colorHex: '#1F6E43' },
  { name: 'Keuangan', colorHex: '#C85A17' },
  { name: 'Pribadi', colorHex: '#3B82F6' },
]

export function normalizePhoneNumber(phone: string): string {
  const withoutJid = phone.split('@')[0].split(':')[0]
  const digits = withoutJid.replace(/\D/g, '')
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`
  }
  return digits
}

export interface UserAttributes {
  phoneNumber: string
  name: string
  timezone: string
  dailyAiLimit: number
  categories: UserCategory[]
  createdAt: Date
  updatedAt: Date
}

export type UserDocument = HydratedDocument<UserAttributes>

const userCategorySchema = new Schema<UserCategory>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    colorHex: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
)

const userSchema = new Schema<UserAttributes>(
  {
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      set: (value: unknown) => (typeof value === 'string' ? normalizePhoneNumber(value) : value),
    },
    name: {
      type: String,
      default: '',
      trim: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Jakarta',
      trim: true,
    },
    dailyAiLimit: {
      type: Number,
      default: 20,
      min: 0,
    },
    categories: {
      type: [userCategorySchema],
      default: () => DEFAULT_USER_CATEGORIES.map((category) => ({ ...category })),
    },
  },
  {
    timestamps: true,
  }
)

export const User: Model<UserAttributes> =
  (mongoose.models.User as Model<UserAttributes>) ||
  mongoose.model<UserAttributes>('User', userSchema)

export default User
