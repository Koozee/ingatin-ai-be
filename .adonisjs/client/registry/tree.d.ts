/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  auth: {
    requestOtp: typeof routes['auth.request_otp']
    verify: typeof routes['auth.verify']
    me: typeof routes['auth.me']
    updateMe: typeof routes['auth.update_me']
  }
  notes: {
    index: typeof routes['notes.index']
    store: typeof routes['notes.store']
    update: typeof routes['notes.update']
    destroy: typeof routes['notes.destroy']
  }
  reminders: {
    index: typeof routes['reminders.index']
    store: typeof routes['reminders.store']
    update: typeof routes['reminders.update']
    destroy: typeof routes['reminders.destroy']
  }
  categories: {
    store: typeof routes['categories.store']
    destroy: typeof routes['categories.destroy']
  }
}
