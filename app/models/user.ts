import mongoose, { Schema, type Document, type Model } from 'mongoose'
import hash from '@adonisjs/core/services/hash'
import { errors } from '@adonisjs/auth'
import AccessToken from '#models/access_token'
import stringHelpers from '@adonisjs/core/helpers/string'

export interface IUser extends Document {
  id: string
  fullName: string | null
  email: string
  whatsappNumber: string
  password: string
  createdAt: Date
  updatedAt: Date
  isVerified: boolean
  initials: string
  currentAccessToken?: {
    identifier: string
    token: string
    name: string
    abilities: string[]
  }
}

export interface IUserModel extends Model<IUser> {
  verifyCredentials(email: string, passwordString: string): Promise<IUser>
  accessTokens: {
    create(
      user: IUser,
      abilities?: string[],
      options?: { name?: string; expiresIn?: number }
    ): Promise<{ value: { release: () => string }; identifier: string }>
    delete(user: IUser, identifier: string): Promise<void>
  }
}

const userSchema = new Schema<IUser, IUserModel>(
  {
    fullName: {
      type: String,
      default: null,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    whatsappNumber: {
      type: String,
      default: null,
      unique: true,
      trim: true,
      index: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    password: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_, ret: any) => {
        ret.id = ret._id.toString()
        delete ret._id
        delete ret.__v
        delete ret.password
        return ret
      },
    },
    toObject: {
      virtuals: true,
      transform: (_, ret: any) => {
        ret.id = ret._id.toString()
        delete ret._id
        delete ret.__v
        delete ret.password
        return ret
      },
    },
  }
)

userSchema.virtual('id').get(function () {
  return (this._id as any).toHexString()
})

userSchema.virtual('initials').get(function () {
  const [first, last] = this.fullName ? this.fullName.split(' ') : this.email.split('@')
  if (first && last) {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()
  }
  return `${first.slice(0, 2)}`.toUpperCase()
})

userSchema.pre('save', async function () {
  if (this.isModified('password')) {
    this.password = await hash.make(this.password)
  }
})

userSchema.statics.verifyCredentials = async function (
  email: string,
  passwordString: string
): Promise<IUser> {
  const user = await this.findOne({ email: email.toLowerCase().trim() })
  if (!user) {
    throw new errors.E_INVALID_CREDENTIALS('Invalid credentials')
  }

  const isValid = await hash.verify(user.password, passwordString)
  if (!isValid) {
    throw new errors.E_INVALID_CREDENTIALS('Invalid credentials')
  }

  return user
}

export const User =
  (mongoose.models.User as IUserModel) || mongoose.model<IUser, IUserModel>('User', userSchema)

User.accessTokens = {
  async create(
    user: IUser,
    abilities: string[] = ['*'],
    options: { name?: string; expiresIn?: number } = {}
  ) {
    const rawToken = stringHelpers.random(64)
    const tokenRecord = await AccessToken.create({
      userId: user._id,
      token: rawToken,
      name: options.name || 'default',
      abilities: abilities || ['*'],
      expiresAt: options.expiresIn ? new Date(Date.now() + options.expiresIn * 1000) : undefined,
    })

    return {
      value: {
        release: () => rawToken,
      },
      identifier: (tokenRecord as any)._id.toString(),
    }
  },

  async delete(user: IUser, identifier: string) {
    await AccessToken.findOneAndDelete({
      _id: identifier,
      userId: user._id,
    })
  },
}

export default User
