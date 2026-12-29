import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, test } from 'vitest'
import GuestTourEnded from '~/components/GuestTourEnded.vue'
import GuestTourHeader from '~/components/GuestTourHeader.vue'
import GuestTourScreen from '~/components/GuestTourScreen.vue'
import GuestTourStationList from '~/components/GuestTourStationList.vue'
import GuestTourTeaser from '~/components/GuestTourTeaser.vue'
import TourCountdown from '~/components/TourCountdown.vue'

const start = Date.parse('2026-12-10T08:05:00Z')
const stops = [
  { id: 1, label: 'Marktplatz', latitude: 52.51, longitude: 13.40, status: 'visited' },
  { id: 2, label: 'Brunnen', latitude: 52.52, longitude: 13.41, status: 'skipped' },
  { id: 3, label: 'Kirche', latitude: 52.53, longitude: 13.42, status: 'current' },
  { id: 4, label: 'Rathaus', latitude: 52.54, longitude: 13.43, status: 'pending' },
]
const tour = {
  name: 'Abendrunde',
  plannedDate: '2026-12-10',
  plannedTime: '09:05',
  groupSize: 1,
  status: 'active',
  sharing: true,
  stops,
  currentStopId: 3,
  nextStopId: 4,
  location: null,
}

test('GuestTourScreen labels the section by its title and shows optional guest content', async () => {
  const screen = await mountSuspended(GuestTourScreen, {
    props: { tourName: tour.name, groupSize: 1000, message: 'Willkommen' },
    slots: { default: '<a href="/info">Mehr erfahren</a>' },
  })
  expect(screen.get('section').attributes('aria-labelledby')).toBe(screen.get('h1').attributes('id'))
  expect(screen.get('h1').text()).toBe(tour.name)
  expect(screen.get('[role="status"]').text()).toBe('Willkommen')
  expect(screen.text()).toContain('1.000 Personen')
  expect(screen.get('a').text()).toBe('Mehr erfahren')
  await screen.setProps({ groupSize: null })
  expect(screen.text()).not.toContain('Personen')
})

test('GuestTourEnded announces that the named tour is over', async () => {
  const ended = await mountSuspended(GuestTourEnded, { props: { tourName: tour.name, groupSize: 1 } })
  expect(ended.get('h1').text()).toBe(tour.name)
  expect(ended.get('[role="status"]').text()).toBe('Die Tour ist beendet.')
  expect(ended.text()).toContain('1 Person')
})

test('GuestTourHeader shows the current station and changes location feedback for stale and offline states', async () => {
  const header = await mountSuspended(GuestTourHeader, {
    props: { tour, titleId: 'tour-title', offline: false, stale: false, now: start },
  })
  expect(header.get('#tour-title').text()).toBe(tour.name)
  expect(header.text()).toContain('Aktuelle Station: Kirche')
  expect(header.text()).toContain('Warte auf Standort')

  const location = { latitude: 52.53, longitude: 13.42, accuracyMeters: 10, recordedAt: start - 5 * 60_000 }
  await header.setProps({ tour: { ...tour, location, currentStopId: null }, stale: true })
  expect(header.text()).toContain('Keine weiteren Stationen')
  expect(header.text()).toContain('Standort nicht aktuell')
  expect(header.text()).toContain('Vor 5 Min. aktualisiert')

  await header.setProps({ offline: true })
  expect(header.get('[role="status"]').text()).toContain('Letzter geladener Stand')
  expect(header.text()).not.toContain('aktualisiert')
})

test('GuestTourStationList counts visited and skipped stops and emits the chosen stop', async () => {
  const list = await mountSuspended(GuestTourStationList, { props: { tour } })
  expect(list.get('progress').attributes()).toMatchObject({ value: '2', max: '4' })
  expect(list.get('[aria-current="step"]').text()).toContain('Kirche')
  await list.get('[aria-current="step"] button').trigger('click')
  expect(list.emitted('select')).toEqual([[stops[2]]])

  await list.setProps({ tour: { ...tour, stops: [], currentStopId: null } })
  expect(list.find('ol').exists()).toBe(false)
  expect(list.get('progress').attributes('aria-hidden')).toBe('true')
  expect(list.text()).toContain('Es sind noch keine Stationen geplant.')
})

test('GuestTourTeaser shows the Berlin start time, map action, and reconnection state', async () => {
  const teaser = await mountSuspended(GuestTourTeaser, {
    props: {
      tourName: tour.name, groupSize: null, plannedDate: tour.plannedDate,
      plannedTime: tour.plannedTime, now: start - 60_000, offline: true,
    },
  })
  expect(teaser.text()).toContain('10. Dezember 2026, 09:05 Uhr')
  expect(teaser.text()).toContain('Wir versuchen es erneut.')
  expect(teaser.find('[role="timer"]').exists()).toBe(true)
  expect(teaser.get('button').text()).toBe('Karte anzeigen')
  await teaser.get('button').trigger('click')
  expect(teaser.emitted('showMap')).toEqual([[]])

  await teaser.setProps({ now: start, offline: false })
  expect(teaser.find('[role="timer"]').exists()).toBe(false)
  expect(teaser.text()).toContain('Startet in Kürze!')
  expect(teaser.text()).not.toContain('Wir versuchen es erneut.')
  await teaser.setProps({ plannedTime: null })
  expect(teaser.text()).not.toContain('Startet in Kürze!')
})

test('TourCountdown rounds partial minutes up, pluralizes the units, and clears at start', async () => {
  const countdown = await mountSuspended(TourCountdown, {
    props: { startsAt: start, now: start - ((1440 + 2 * 60 + 2) * 60_000 + 1) },
  })
  const units = () => countdown.get('[role="timer"]').findAll(':scope > div').map(unit => unit.text())
  expect(units()).toEqual(['1Tag', '2Stunden', '3Minuten'])
  await countdown.setProps({ now: start - 1 })
  expect(units().at(-1)).toBe('1Minute')
  await countdown.setProps({ now: start })
  expect(countdown.find('[role="timer"]').exists()).toBe(false)
})
