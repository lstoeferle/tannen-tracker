import { and, asc, eq, gt } from 'drizzle-orm'
import type { AdminTour, GuestTour, GuestTourResponse } from '#shared/types/tour'
import { tourStaleAfter } from '#shared/utils/tour-time'
import { liveLocations, stops, tours } from '../db/schema'
import type { TourReader, Transaction } from './database'

type TourRow = typeof tours.$inferSelect
type StopRow = typeof stops.$inferSelect

export function missingTour() {
  return createError({ statusCode: 404, statusMessage: 'Tour not found' })
}

export function conflict() {
  return createError({ statusCode: 409, statusMessage: 'Tour state conflict' })
}

export function getTour(db: TourReader, id: number) {
  const tour = db.select().from(tours).where(eq(tours.id, id)).get()
  if (!tour) throw missingTour()
  return tour
}

export function getActiveTour(db: TourReader) {
  return db.select({ id: tours.id, name: tours.name }).from(tours).where(eq(tours.status, 'active')).get()
}

export function getStops(db: TourReader, id: number) {
  return db.select().from(stops).where(eq(stops.tourId, id)).orderBy(asc(stops.position)).all()
}

export function getUndoableAdvance(orderedStops: StopRow[]) {
  // Completed stations stay in route order; only pending stations can be reordered.
  return orderedStops.findLast(stop => stop.status === 'visited' || stop.status === 'skipped')
}

export function getUndoableStart(orderedStops: StopRow[]) {
  const first = orderedStops[0]
  if (first?.status === 'current' && !getUndoableAdvance(orderedStops)) return first
}

function publicStop(stop: StopRow) {
  const { id, label, latitude, longitude, status } = stop
  return { id, label, latitude, longitude, status }
}

function tourSnapshot(db: Transaction, tour: TourRow, orderedStops: StopRow[]): GuestTour {
  const { name, plannedDate, plannedTime, groupSize, status } = tour
  const sharing = status === 'active'
  const location = sharing
    ? db.select({
        latitude: liveLocations.latitude,
        longitude: liveLocations.longitude,
        accuracyMeters: liveLocations.accuracyMeters,
        recordedAt: liveLocations.recordedAt,
      }).from(liveLocations).where(eq(liveLocations.tourId, tour.id)).get() ?? null
    : null
  return {
    name, plannedDate, plannedTime, groupSize, status, sharing, location,
    stops: orderedStops.map(publicStop),
    currentStopId: orderedStops.find(stop => stop.status === 'current')?.id ?? null,
    nextStopId: orderedStops.find(stop => stop.status === 'pending')?.id ?? null,
  }
}

export function findSharedTour(db: TourReader, digest: string, now = Date.now()) {
  return db.select().from(tours).where(and(
    eq(tours.shareTokenDigest, digest),
    gt(tours.shareExpiresAt, now),
  )).get()
}

export function getGuestSnapshot(digest: string): GuestTourResponse | null {
  const now = Date.now()
  return getDatabase().transaction(db => {
    const tour = findSharedTour(db, digest, now)
    if (!tour) return null
    const { name, groupSize, status, plannedDate, plannedTime } = tour
    const cutoff = tourStaleAfter(plannedDate, plannedTime)
    if (status === 'finished' || !Number.isFinite(cutoff) || now > cutoff) {
      return { name, groupSize, status: 'finished' }
    }
    return { ...tourSnapshot(db, tour, getStops(db, tour.id)), status }
  })
}

export function adminSnapshot(db: Transaction, id: number): AdminTour {
  const tour = getTour(db, id)
  const orderedStops = getStops(db, id)
  const shareToken = tour.shareTokenSeed ? guestShareToken(tour.shareTokenSeed) : null
  return {
    ...tourSnapshot(db, tour, orderedStops),
    id,
    revision: tour.revision,
    otherActiveTour: tour.status === 'planned' ? getActiveTour(db) ?? null : null,
    canUndoStart: tour.status === 'active' && getUndoableStart(orderedStops) !== undefined,
    canUndoAdvance: tour.status === 'active' && getUndoableAdvance(orderedStops) !== undefined,
    sharePath: shareToken && tokenDigest(shareToken) === tour.shareTokenDigest ? `/t/${shareToken}` : null,
    shareExpiresAt: tour.shareExpiresAt,
    createdAt: tour.createdAt,
    startedAt: tour.startedAt,
    finishedAt: tour.finishedAt,
  }
}

export function mutateTour(
  id: number,
  revision: number,
  change: (db: Transaction, tour: TourRow) => void,
  allowFinished = false,
) {
  return getDatabase().transaction(db => {
    const tour = getTour(db, id)
    if (tour.revision !== revision || (!allowFinished && tour.status === 'finished')) {
      throw conflict()
    }
    change(db, tour)
    db.update(tours).set({ revision: revision + 1 }).where(eq(tours.id, id)).run()
    return adminSnapshot(db, id)
  }, { behavior: 'immediate' })
}

export function setStopStatus(db: Transaction, stopId: number, status: StopRow['status']) {
  db.update(stops).set({ status }).where(eq(stops.id, stopId)).run()
}

export function requireEditableStop(db: Transaction, tour: TourRow, stopId: number) {
  const stop = db.select().from(stops).where(and(eq(stops.id, stopId), eq(stops.tourId, tour.id))).get()
  if (!stop) throw createError({ statusCode: 404, statusMessage: 'Stop not found' })
  if (stop.status !== 'pending') throw conflict()
  return stop
}
