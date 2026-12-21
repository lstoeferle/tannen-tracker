import { DateTime } from 'luxon'
import type { LocationFix } from '#shared/types/tour'
import { tourTimeZone } from '../../shared/utils/tour-time.ts'

export function expiryInput(cutoff: number | null) {
  if (cutoff === null) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tourTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(cutoff - 1)
  return parts.filter(part => ['year', 'month', 'day'].includes(part.type)).map(part => part.value).join('-')
}

export function defaultExpiryDate(plannedDate: string) {
  return DateTime.fromISO(plannedDate, { zone: tourTimeZone }).plus({ days: 7 }).toISODate() ?? ''
}

export function isLocationStale(location: LocationFix | null | undefined, now: number) {
  return location != null && now - location.recordedAt >= 5 * 60_000
}

export function responseStatus(error: unknown) {
  if (error && typeof error === 'object' && 'statusCode' in error) return error.statusCode
}
