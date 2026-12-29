import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { liveLocations, tours } from '../../db/schema'

const locationMessage = z.object({
  lat: latitude,
  lon: longitude,
  tst: z.number().int().positive(),
  acc: z.number().nonnegative().optional(),
})

export default defineEventHandler(async event => {
  const config = useRuntimeConfig(event)
  const basic = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(getRequestHeader(event, 'authorization') ?? '')
  const decoded = basic ? Buffer.from(basic[1]!, 'base64').toString('utf8') : ''
  const separator = decoded.indexOf(':')
  if (!config.trackingUsername || separator < 0 || decoded.slice(0, separator) !== config.trackingUsername
    || !credentialMatches(decoded.slice(separator + 1), config.trackingToken)) {
    setResponseHeader(event, 'WWW-Authenticate', 'Basic realm="Location tracking"')
    throw createError({ statusCode: 401, statusMessage: 'Invalid credentials' })
  }

  const raw = await readSmallBody(event)
  if (!raw.trim()) return []
  let message: unknown
  try {
    message = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON' })
  }
  if (!message || typeof message !== 'object' || !('_type' in message) || message._type !== 'location') return []
  const { lat, lon, tst, acc } = validate(locationMessage, message)
  const recordedAt = tst * 1000
  if (recordedAt > Date.now() + 30_000) {
    throw createError({ statusCode: 400, statusMessage: 'Location timestamp is in the future' })
  }
  try {
    const outcome = getDatabase().transaction(db => {
      const tour = db.select().from(tours).where(eq(tours.status, 'active')).get()
      if (!tour) return 'ignored (no active tour)'
      if (tour.startedAt === null || recordedAt < tour.startedAt) return 'ignored (fix predates the tour start)'
      const existing = db.select().from(liveLocations).where(eq(liveLocations.tourId, tour.id)).get()
      if (existing && existing.recordedAt >= recordedAt) return 'ignored (fix is not newer than the saved fix)'
      const fix = { latitude: lat, longitude: lon, recordedAt, accuracyMeters: acc ?? null }
      db.insert(liveLocations).values({ tourId: tour.id, ...fix })
        .onConflictDoUpdate({ target: liveLocations.tourId, set: fix }).run()
      return 'saved'
    }, { behavior: 'immediate' })
    if (import.meta.dev) console.info(`Location report: ${outcome}`)
  } catch {
    // Database exceptions may include the coordinates as SQL parameters.
    console.error('Location fix could not be stored')
    throw createError({ statusCode: 503, statusMessage: 'Tracking temporarily unavailable' })
  }
  return []
})
