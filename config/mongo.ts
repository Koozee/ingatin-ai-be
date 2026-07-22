import env from '#start/env'

export default {
  uri: env.get('MONGO_URI'),
}