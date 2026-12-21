import { DateTime } from 'luxon'
import type { LocationFix, StopStatus, TourStatus } from '#shared/types/tour'
import { tourTimeZone } from '#shared/utils/tour-time'

export const tourStatusLabels: Record<TourStatus, string> = {
  planned: 'Geplant', active: 'Läuft', finished: 'Abgeschlossen',
}

export const stopStatusLabels: Record<StopStatus, string> = {
  pending: 'Offen', current: 'Aktuell', visited: 'Besucht', skipped: 'Übersprungen',
}

export function groupSizeLabel(size: number) {
  return `${size.toLocaleString('de-DE')} ${size === 1 ? 'Person' : 'Personen'}`
}

const dateFormats = {
  long: new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeZone: tourTimeZone }),
  short: new Intl.DateTimeFormat('de-DE', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: tourTimeZone,
  }),
}

export function plannedStart(date: string, time: string | null, format: keyof typeof dateFormats = 'long') {
  const day = dateFormats[format].format(new Date(`${date}T12:00:00Z`))
  return time ? `${day}, ${time} Uhr` : day
}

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

export function locationAge(recordedAt: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - recordedAt) / 1000))
  return seconds < 60 ? `${seconds} Sek.` : `${Math.floor(seconds / 60)} Min.`
}

export function isLocationStale(location: LocationFix | null | undefined, now: number) {
  return location != null && now - location.recordedAt >= 5 * 60_000
}

export function responseStatus(error: unknown) {
  if (error && typeof error === 'object' && 'statusCode' in error) return error.statusCode
}
