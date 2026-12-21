import { tourTimeZone } from '../shared/utils/tour-time'

export default defineI18nConfig(() => ({
  fallbackLocale: 'de',
  datetimeFormats: {
    de: {
      longDate: { dateStyle: 'long', timeZone: tourTimeZone },
      shortDate: { day: 'numeric', month: 'short', year: 'numeric', timeZone: tourTimeZone },
      plannedTime: { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' },
      locationTimestamp: { dateStyle: 'medium', timeStyle: 'medium' },
    },
  },
}))
