import '@adonisjs/core/types/http'

export type ScannedRoutes = {
  ALL: {}
  GET: {}
  HEAD: {}
  POST: {}
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}
