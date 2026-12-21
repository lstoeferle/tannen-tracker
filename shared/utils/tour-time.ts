import { DateTime } from 'luxon'

export const tourTimeZone = 'Europe/Berlin'

export function plannedStartTimestamp(date: string, time: string | null) {
  if (!time) return null
  const start = DateTime.fromISO(`${date}T${time}`, { zone: tourTimeZone })
  if (!start.isValid || start.toFormat('HH:mm') !== time) return null
  return Math.min(...start.getPossibleOffsets().map(option => option.toMillis()))
}

export function tourStaleAfter(date: string, time: string | null) {
  const start = plannedStartTimestamp(date, time)
    ?? DateTime.fromISO(date, { zone: tourTimeZone }).endOf('day').toMillis()
  return start + 48 * 60 * 60_000
}
