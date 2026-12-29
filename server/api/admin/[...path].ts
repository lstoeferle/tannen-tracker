import { randomBytes } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import { createRouter, isError, useBase, type H3Event } from 'h3'
import { DateTime } from 'luxon'
import { z } from 'zod'
import { tourTimeZone } from '#shared/utils/tour-time'
import { liveLocations, stops, tours } from '../../db/schema'

const router = createRouter()
const tourPath = '/tours/:id'
const stopPath = `${tourPath}/stops/:stopId`
const sharePath = `${tourPath}/share-link`
const removedStops = new Map<number, {
  stop: typeof stops.$inferSelect
  revision: number
  expiry: ReturnType<typeof setTimeout>
}>()

function pathId(event: H3Event, name = 'id') {
  const value = getRouterParam(event, name) ?? ''
  if (!/^[1-9]\d*$/.test(value)) throw missingTour()
  return validate(positiveId, Number(value))
}

router.get('/tracking-setup', defineEventHandler(event => {
  const { appOrigin, trackingUsername, trackingToken } = useRuntimeConfig(event)
  if (!trackingUsername || !trackingToken) return { enabled: false as const }

  return {
    enabled: true as const,
    username: trackingUsername,
    url: new URL('/api/tracking/location', appOrigin || getRequestURL(event).origin).href,
  }
}))

router.get('/tours', defineEventHandler(() => {
  return getDatabase().select({
    id: tours.id,
    name: tours.name,
    plannedDate: tours.plannedDate,
    plannedTime: tours.plannedTime,
    status: tours.status,
  }).from(tours).orderBy(desc(tours.plannedDate), desc(tours.id)).all()
}))

router.post('/tours', defineEventHandler(async event => {
  const body = await tourBody(event, tourDetails)
  const tour = getDatabase().transaction(db => {
    const { id } = db.insert(tours).values({ ...body, createdAt: Date.now() }).returning({ id: tours.id }).get()
    return adminSnapshot(db, id)
  })
  setResponseStatus(event, 201)
  return tour
}))

router.get(tourPath, defineEventHandler(event => {
  return getDatabase().transaction(db => adminSnapshot(db, pathId(event)))
}))

router.patch(tourPath, defineEventHandler(async event => {
  const id = pathId(event)
  const { revision, ...details } = await tourBody(event, tourDetails.partial().extend(revisionBody.shape))
  if (!Object.keys(details).length) throw createError({ statusCode: 400, statusMessage: 'Missing details' })
  return mutateTour(id, revision, db => {
    db.update(tours).set(details).where(eq(tours.id, id)).run()
  })
}))

router.delete(tourPath, defineEventHandler(async event => {
  const id = pathId(event)
  const { revision, name } = await tourBody(event, revisionBody.extend({ name: z.string().min(1).max(120) }))
  getDatabase().transaction(db => {
    const tour = getTour(db, id)
    if (tour.revision !== revision || tour.name !== name) throw conflict()
    // Foreign keys also delete this tour's stations and live location.
    db.delete(tours).where(eq(tours.id, id)).run()
  }, { behavior: 'immediate' })

  for (const [stopId, removal] of removedStops) {
    if (removal.stop.tourId !== id) continue
    clearTimeout(removal.expiry)
    removedStops.delete(stopId)
  }
  setResponseStatus(event, 204)
  return null
}))

router.post(`${tourPath}/stops`, defineEventHandler(async event => {
  const id = pathId(event)
  const { revision, ...details } = await tourBody(event, stopDetails.extend(revisionBody.shape))
  const snapshot = mutateTour(id, revision, (db, tour) => {
    const ordered = getStops(db, id)
    const becomesCurrent = tour.status === 'active' && !ordered.some(stop => stop.status === 'current')
    db.insert(stops).values({
      ...details,
      tourId: id,
      position: (ordered.at(-1)?.position ?? -1) + 1,
      status: becomesCurrent ? 'current' : 'pending',
    }).run()
  })
  setResponseStatus(event, 201)
  return snapshot
}))

router.patch(stopPath, defineEventHandler(async event => {
  const id = pathId(event)
  const stopId = pathId(event, 'stopId')
  const { revision, ...details } = await tourBody(event, stopDetails.partial().extend(revisionBody.shape))
  if (!Object.keys(details).length) throw createError({ statusCode: 400, statusMessage: 'Missing details' })
  return mutateTour(id, revision, (db, tour) => {
    requireEditableStop(db, tour, stopId)
    db.update(stops).set(details).where(eq(stops.id, stopId)).run()
  })
}))

router.delete(stopPath, defineEventHandler(async event => {
  const id = pathId(event)
  const stopId = pathId(event, 'stopId')
  const { revision } = await tourBody(event, revisionBody)
  let removed!: typeof stops.$inferSelect
  const snapshot = mutateTour(id, revision, (db, tour) => {
    removed = requireEditableStop(db, tour, stopId)
    db.delete(stops).where(eq(stops.id, stopId)).run()
  })
  // Keep the original row briefly for undo after the deletion has committed.
  removedStops.set(stopId, {
    stop: removed,
    revision: snapshot.revision,
    expiry: setTimeout(() => removedStops.delete(stopId), 60_000).unref(),
  })
  return snapshot
}))

router.post(`${stopPath}/restore`, defineEventHandler(async event => {
  const id = pathId(event)
  const stopId = pathId(event, 'stopId')
  const { revision } = await tourBody(event, revisionBody)
  const removal = removedStops.get(stopId)
  if (!removal || removal.stop.tourId !== id || removal.revision !== revision) throw conflict()
  const snapshot = mutateTour(id, revision, db => {
    db.insert(stops).values(removal.stop).run()
  })
  clearTimeout(removal.expiry)
  removedStops.delete(stopId)
  return snapshot
}))

router.put(`${tourPath}/stop-order`, defineEventHandler(async event => {
  const id = pathId(event)
  const { revision, stopIds } = await tourBody(event, revisionBody.extend({ stopIds: z.array(positiveId) }))
  return mutateTour(id, revision, db => {
    const ordered = getStops(db, id)
    const requestedIds = new Set(stopIds)
    const current = ordered.find(stop => stop.status === 'current')
    const reorderCurrent = current !== undefined && requestedIds.has(current.id)
    // A pending-only request still reorders the upcoming stops without changing the current one.
    const sortable = ordered.filter(stop => stop.status === 'pending'
      || (reorderCurrent && stop.id === current.id))
    if (stopIds.length !== sortable.length || requestedIds.size !== sortable.length
      || sortable.some(stop => !requestedIds.has(stop.id))) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid stop order' })
    }
    // Move the affected stops away from occupied positions before assigning their final slots.
    for (const [index, stop] of sortable.entries()) {
      db.update(stops).set({ position: -index - 1 }).where(eq(stops.id, stop.id)).run()
    }
    for (const [index, stopId] of stopIds.entries()) {
      db.update(stops).set({ position: sortable[index]!.position }).where(eq(stops.id, stopId)).run()
    }
    const first = stopIds[0]
    if (reorderCurrent && first !== undefined && first !== current.id) {
      setStopStatus(db, current.id, 'pending')
      setStopStatus(db, first, 'current')
    }
  })
}))

const actionBody = revisionBody.extend({
  action: z.enum(['start', 'undo-start', 'advance', 'undo-advance', 'skip', 'finish']),
  expectedCurrentStopId: positiveId.optional(),
}).refine(value => !['undo-start', 'advance', 'skip'].includes(value.action) || value.expectedCurrentStopId !== undefined)

router.post(`${tourPath}/actions`, defineEventHandler(async event => {
  const id = pathId(event)
  const { revision, action, expectedCurrentStopId } = await tourBody(event, actionBody)
  return mutateTour(id, revision, (db, tour) => {
    const ordered = getStops(db, id)
    const pending = ordered.find(stop => stop.status === 'pending')
    const current = ordered.find(stop => stop.status === 'current')
    const now = Date.now()
    if (action === 'start') {
      if (tour.status !== 'planned' || !pending || getActiveTour(db)) throw conflict()
      db.update(tours).set({ status: 'active', startedAt: now }).where(eq(tours.id, id)).run()
      setStopStatus(db, pending.id, 'current')
      return
    }
    if (tour.status !== 'active') throw conflict()
    switch (action) {
      case 'undo-start': {
        const first = getUndoableStart(ordered)
        if (!first || first.id !== expectedCurrentStopId) throw conflict()
        db.update(tours).set({ status: 'planned', startedAt: null }).where(eq(tours.id, id)).run()
        setStopStatus(db, first.id, 'pending')
        db.delete(liveLocations).where(eq(liveLocations.tourId, id)).run()
        break
      }
      case 'advance':
      case 'skip':
        if (!current || current.id !== expectedCurrentStopId) throw conflict()
        setStopStatus(db, current.id, action === 'advance' ? 'visited' : 'skipped')
        if (pending) setStopStatus(db, pending.id, 'current')
        break
      case 'undo-advance': {
        const previous = getUndoableAdvance(ordered)
        if (!previous) throw conflict()
        if (current) setStopStatus(db, current.id, 'pending')
        setStopStatus(db, previous.id, 'current')
        break
      }
      case 'finish':
        db.update(tours).set({ status: 'finished', finishedAt: now })
          .where(eq(tours.id, id)).run()
        db.delete(liveLocations).where(eq(liveLocations.tourId, id)).run()
        if (current) setStopStatus(db, current.id, 'pending')
        break
    }
  })
}))

function expiryAt(expiryDate: string) {
  const day = DateTime.fromISO(expiryDate, { zone: tourTimeZone })
  // Store the exclusive cutoff at the start of the following local day.
  return day.plus({ days: 1 }).startOf('day').toMillis()
}

router.post(sharePath, defineEventHandler(async event => {
  const id = pathId(event)
  const { revision, expiryDate } = await tourBody(event, revisionBody.extend({ expiryDate: calendarDate }))
  const shareTokenSeed = randomBytes(32).toString('base64url')
  const token = guestShareToken(shareTokenSeed)
  const tour = mutateTour(id, revision, db => {
    db.update(tours).set({
      shareTokenDigest: tokenDigest(token),
      shareTokenSeed,
      shareExpiresAt: expiryAt(expiryDate),
    }).where(eq(tours.id, id)).run()
  }, true)
  return { tour, sharePath: `/t/${token}` }
}))

router.patch(sharePath, defineEventHandler(async event => {
  const id = pathId(event)
  const { revision, expiryDate } = await tourBody(event, revisionBody.extend({ expiryDate: calendarDate }))
  return mutateTour(id, revision, (db, tour) => {
    if (!tour.shareTokenDigest) throw conflict()
    db.update(tours).set({ shareExpiresAt: expiryAt(expiryDate) })
      .where(eq(tours.id, id)).run()
  }, true)
}))

router.delete(sharePath, defineEventHandler(async event => {
  const id = pathId(event)
  const { revision } = await tourBody(event, revisionBody)
  return mutateTour(id, revision, db => {
    db.update(tours).set({ shareTokenDigest: null, shareTokenSeed: null, shareExpiresAt: null }).where(eq(tours.id, id)).run()
  }, true)
}))

const handler = useBase('/api/admin', router.handler)

export default defineEventHandler(async event => {
  const session = await requireUserSession(event)
  if (!isAdminSession(event, session)) {
    await clearUserSession(event)
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }
  if (getMethod(event) !== 'GET') requireSameOrigin(event)
  try {
    return await handler(event)
  } catch (error) {
    if (isError(error) && error.statusCode < 500) throw error
    // Database exceptions may include private stop labels or coordinates.
    console.error('Admin tour request failed')
    throw createError({ statusCode: 503, statusMessage: 'Tour administration temporarily unavailable' })
  }
})
