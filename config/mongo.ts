import env from '#start/env'

export default {
  uri: env.get('MONGODB_URI'),
}
