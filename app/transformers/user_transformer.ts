import type { IUser } from '#models/user'
import { BaseTransformer } from '@adonisjs/core/transformers'

export default class UserTransformer extends BaseTransformer<IUser> {
  toObject() {
    return {
      id: this.resource.id || (this.resource as any)._id?.toString(),
      fullName: this.resource.fullName,
      email: this.resource.email,
      createdAt: this.resource.createdAt,
      updatedAt: this.resource.updatedAt,
      initials: this.resource.initials,
    }
  }
}
