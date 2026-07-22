import type { ApplicationService } from '@adonisjs/core/types'
import mongoose from 'mongoose'

export default class MongoProvider {
  constructor(protected app: ApplicationService) {}

  public async boot() {
    const uri = this.app.config.get('mongo.uri')
    await mongoose.connect(uri as string, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    })
    console.log('MongoDB connected')
  }

  public async shutdown() {
    await mongoose.disconnect()
  }
}