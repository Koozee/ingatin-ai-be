/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

const placeholder: any = {}

const routes = {
  'auth.request_otp': {
    methods: ["POST"],
    pattern: '/api/v1/auth/request-otp',
    tokens: [{"old":"/api/v1/auth/request-otp","type":0,"val":"api","end":""},{"old":"/api/v1/auth/request-otp","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/request-otp","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/request-otp","type":0,"val":"request-otp","end":""}],
    types: placeholder as Registry['auth.request_otp']['types'],
  },
  'auth.verify': {
    methods: ["POST"],
    pattern: '/api/v1/auth/verify',
    tokens: [{"old":"/api/v1/auth/verify","type":0,"val":"api","end":""},{"old":"/api/v1/auth/verify","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/verify","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/verify","type":0,"val":"verify","end":""}],
    types: placeholder as Registry['auth.verify']['types'],
  },
  'auth.me': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/me',
    tokens: [{"old":"/api/v1/me","type":0,"val":"api","end":""},{"old":"/api/v1/me","type":0,"val":"v1","end":""},{"old":"/api/v1/me","type":0,"val":"me","end":""}],
    types: placeholder as Registry['auth.me']['types'],
  },
  'auth.update_me': {
    methods: ["PATCH"],
    pattern: '/api/v1/me',
    tokens: [{"old":"/api/v1/me","type":0,"val":"api","end":""},{"old":"/api/v1/me","type":0,"val":"v1","end":""},{"old":"/api/v1/me","type":0,"val":"me","end":""}],
    types: placeholder as Registry['auth.update_me']['types'],
  },
  'notes.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/notes',
    tokens: [{"old":"/api/v1/notes","type":0,"val":"api","end":""},{"old":"/api/v1/notes","type":0,"val":"v1","end":""},{"old":"/api/v1/notes","type":0,"val":"notes","end":""}],
    types: placeholder as Registry['notes.index']['types'],
  },
  'notes.store': {
    methods: ["POST"],
    pattern: '/api/v1/notes',
    tokens: [{"old":"/api/v1/notes","type":0,"val":"api","end":""},{"old":"/api/v1/notes","type":0,"val":"v1","end":""},{"old":"/api/v1/notes","type":0,"val":"notes","end":""}],
    types: placeholder as Registry['notes.store']['types'],
  },
  'notes.update': {
    methods: ["PATCH"],
    pattern: '/api/v1/notes/:id',
    tokens: [{"old":"/api/v1/notes/:id","type":0,"val":"api","end":""},{"old":"/api/v1/notes/:id","type":0,"val":"v1","end":""},{"old":"/api/v1/notes/:id","type":0,"val":"notes","end":""},{"old":"/api/v1/notes/:id","type":1,"val":"id","end":""}],
    types: placeholder as Registry['notes.update']['types'],
  },
  'notes.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/notes/:id',
    tokens: [{"old":"/api/v1/notes/:id","type":0,"val":"api","end":""},{"old":"/api/v1/notes/:id","type":0,"val":"v1","end":""},{"old":"/api/v1/notes/:id","type":0,"val":"notes","end":""},{"old":"/api/v1/notes/:id","type":1,"val":"id","end":""}],
    types: placeholder as Registry['notes.destroy']['types'],
  },
  'reminders.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/reminders',
    tokens: [{"old":"/api/v1/reminders","type":0,"val":"api","end":""},{"old":"/api/v1/reminders","type":0,"val":"v1","end":""},{"old":"/api/v1/reminders","type":0,"val":"reminders","end":""}],
    types: placeholder as Registry['reminders.index']['types'],
  },
  'reminders.store': {
    methods: ["POST"],
    pattern: '/api/v1/reminders',
    tokens: [{"old":"/api/v1/reminders","type":0,"val":"api","end":""},{"old":"/api/v1/reminders","type":0,"val":"v1","end":""},{"old":"/api/v1/reminders","type":0,"val":"reminders","end":""}],
    types: placeholder as Registry['reminders.store']['types'],
  },
  'reminders.update': {
    methods: ["PATCH"],
    pattern: '/api/v1/reminders/:id',
    tokens: [{"old":"/api/v1/reminders/:id","type":0,"val":"api","end":""},{"old":"/api/v1/reminders/:id","type":0,"val":"v1","end":""},{"old":"/api/v1/reminders/:id","type":0,"val":"reminders","end":""},{"old":"/api/v1/reminders/:id","type":1,"val":"id","end":""}],
    types: placeholder as Registry['reminders.update']['types'],
  },
  'reminders.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/reminders/:id',
    tokens: [{"old":"/api/v1/reminders/:id","type":0,"val":"api","end":""},{"old":"/api/v1/reminders/:id","type":0,"val":"v1","end":""},{"old":"/api/v1/reminders/:id","type":0,"val":"reminders","end":""},{"old":"/api/v1/reminders/:id","type":1,"val":"id","end":""}],
    types: placeholder as Registry['reminders.destroy']['types'],
  },
  'categories.store': {
    methods: ["POST"],
    pattern: '/api/v1/categories',
    tokens: [{"old":"/api/v1/categories","type":0,"val":"api","end":""},{"old":"/api/v1/categories","type":0,"val":"v1","end":""},{"old":"/api/v1/categories","type":0,"val":"categories","end":""}],
    types: placeholder as Registry['categories.store']['types'],
  },
  'categories.destroy': {
    methods: ["DELETE"],
    pattern: '/api/v1/categories/:name',
    tokens: [{"old":"/api/v1/categories/:name","type":0,"val":"api","end":""},{"old":"/api/v1/categories/:name","type":0,"val":"v1","end":""},{"old":"/api/v1/categories/:name","type":0,"val":"categories","end":""},{"old":"/api/v1/categories/:name","type":1,"val":"name","end":""}],
    types: placeholder as Registry['categories.destroy']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
