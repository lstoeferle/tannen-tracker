export default defineNitroPlugin(() => {
  if (!import.meta.dev) validateProductionConfig()

  sessionHooks.hook('fetch', async (session, event) => {
    if (!session.user || isAdminSession(event, session)) return
    await clearUserSession(event)
    delete session.user
  })
})

function validateProductionConfig() {
  const { adminToken, appOrigin, session, trackingToken, trackingUsername } = useRuntimeConfig()
  const origin = URL.parse(appOrigin)
  if (!origin || origin.protocol !== 'https:' || origin.origin !== appOrigin) {
    throw new Error('NUXT_APP_ORIGIN must be the exact public HTTPS origin, without a trailing slash.')
  }

  if (Boolean(trackingUsername) !== Boolean(trackingToken) || !/^[\x21-\x39\x3b-\x7e]*$/.test(trackingUsername)) {
    throw new Error('Set both tracking credentials or leave both empty. The username must be printable ASCII without spaces or colons.')
  }
  const secrets = [adminToken, session.password, ...(trackingToken ? [trackingToken] : [])]
  if (secrets.some(secret => !/^[\x21-\x7e]{32,512}$/.test(secret))) {
    throw new Error('Admin, session and enabled tracking secrets must be 32–512 printable ASCII characters without spaces.')
  }
  if (new Set(secrets).size !== secrets.length) {
    throw new Error('Use distinct values for the admin, session and tracking secrets.')
  }
}
