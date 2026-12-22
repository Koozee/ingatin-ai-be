import logger from '@adonisjs/core/services/logger'
import mongoose from 'mongoose'
import env from '#start/env'

export type DatabaseStatus =
  'disconnected' | 'connected' | 'connecting' | 'disconnecting' | 'unknown'

const READY_STATE_MAP: Record<number, DatabaseStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
}

export class DatabaseService {
  private static listenersRegistered = false

  static async connect(): Promise<void> {
    if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) {
      logger.debug({ status: this.getStatus() }, 'MongoDB connection already active')
      return
    }

    if (!this.listenersRegistered) {
      this.listenersRegistered = true
      mongoose.connection.on('connected', () => {
        logger.info('MongoDB connected')
      })
      mongoose.connection.on('disconnected', () => {
        logger.warn('MongoDB disconnected')
      })
      mongoose.connection.on('error', (error: unknown) => {
        logger.error({ err: error }, 'MongoDB connection error')
      })
    }

    await mongoose.connect(env.get('MONGODB_URI'), {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    })
  }

  static async disconnect(): Promise<void> {
    if (mongoose.connection.readyState === 0) {
      return
    }

    await mongoose.disconnect()
    logger.info('MongoDB disconnected gracefully')
  }

  static isConnected(): boolean {
    return mongoose.connection.readyState === 1
  }

  static getStatus(): DatabaseStatus {
    return READY_STATE_MAP[mongoose.connection.readyState] ?? 'unknown'
  }
}

export default DatabaseService
