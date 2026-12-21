export function useTourDisplay() {
  const { t, d, n } = useI18n()

  function plannedStart(date: string, time: string | null, format: 'longDate' | 'shortDate' = 'longDate') {
    const day = d(new Date(`${date}T12:00:00Z`), format)
    if (!time) return day
    // The stored time is already a Berlin wall-clock time; format it without shifting it.
    return t('details.dateAndTime', { day, time: d(new Date(`${date}T${time}:00Z`), 'plannedTime') })
  }

  function groupSizeLabel(size: number) {
    return t('guest.groupSize', { size: n(size) }, size)
  }

  function locationAge(recordedAt: number, now: number) {
    const seconds = Math.max(0, Math.floor((now - recordedAt) / 1000))
    return seconds < 60
      ? t('location.seconds', { count: n(seconds) })
      : t('location.minutes', { count: n(Math.floor(seconds / 60)) })
  }

  return { plannedStart, groupSizeLabel, locationAge }
}
