export default defineEventHandler(event => {
  const token = getRouterParam(event, 'shareToken') ?? ''
  try {
    const snapshot = /^[A-Za-z0-9_-]{43}$/.test(token) ? getGuestSnapshot(tokenDigest(token)) : null
    if (snapshot) return snapshot
  } catch {
    // The default unhandled-error logger includes the request URL.
    console.error('Guest tour snapshot unavailable')
    setResponseStatus(event, 503)
    return { statusCode: 503, statusMessage: 'Tour temporarily unavailable' }
  }
  setResponseStatus(event, 404)
  return { statusCode: 404, statusMessage: 'Tour not found' }
})
