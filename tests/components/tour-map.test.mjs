import { mountSuspended } from '@nuxt/test-utils/runtime'
import L from 'leaflet'
import { expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import TourMap from '~/components/TourMap.client.vue'

const current = { id: 1, label: 'Kirche', latitude: 52.52, longitude: 13.41, status: 'current' }
const visited = { id: 2, label: 'Brunnen', latitude: 52.51, longitude: 13.40, status: 'visited' }

test('TourMap draws station pins and groups a fresh location at the current station', async () => {
  const location = {
    latitude: current.latitude, longitude: current.longitude,
    accuracyMeters: 10, recordedAt: Date.parse('2026-12-10T09:05:00Z'),
  }
  const wrapper = await mountSuspended(TourMap, { props: { stops: [visited, current], location } })
  expect(wrapper.get('[aria-label="Tourkarte"]').exists()).toBe(true)
  expect(wrapper.get('.stop-pin--visited').attributes('title')).toBe('Brunnen')
  expect(wrapper.get('.stop-pin--current').classes()).toContain('stop-pin--with-group')
  expect(wrapper.get('.leaflet-control-zoom-in').attributes('title')).toBe('Vergrößern')
  expect(wrapper.find('[aria-label="Live-Standort zentrieren"]').exists()).toBe(true)

  await wrapper.setProps({ stale: true })
  expect(wrapper.get('.stop-pin--current').classes()).not.toContain('stop-pin--with-group')
  expect(wrapper.find('[aria-label="Live-Standort zentrieren"]').exists()).toBe(false)
})

test('TourMap only emits map placement in edit mode and wraps the longitude', async () => {
  const createMap = vi.spyOn(L, 'map')
  const wrapper = await mountSuspended(TourMap, { props: { stops: [] } })
  const map = createMap.mock.results[0].value
  const click = () => map.fire('click', { latlng: L.latLng(51, 190) })
  click()
  expect(wrapper.emitted('place')).toBeUndefined()
  expect(wrapper.find('[aria-label="Route und Standort anzeigen"]').exists()).toBe(false)

  await wrapper.setProps({ editable: true, draft: { latitude: 51, longitude: -170 } })
  click()
  expect(wrapper.emitted('place')).toEqual([[{ latitude: 51, longitude: -170 }]])
  expect(wrapper.get('.stop-pin--draft').attributes('title')).toBe('Stationsentwurf')
  const remove = vi.spyOn(map, 'remove')
  wrapper.unmount()
  expect(remove).toHaveBeenCalledOnce()
})

test('TourMap shows the tile error notice until tiles load again', async () => {
  const createTiles = vi.spyOn(L, 'tileLayer')
  const wrapper = await mountSuspended(TourMap, { props: { stops: [current] } })
  const tiles = createTiles.mock.results[0].value
  tiles.fire('tileerror')
  await nextTick()
  expect(wrapper.get('[role="status"]').text()).toBe('Die Karte ist zurzeit nicht vollständig verfügbar.')
  tiles.fire('tileload')
  await nextTick()
  expect(wrapper.find('[role="status"]').exists()).toBe(false)
})

test('TourMap leaves a status message when Leaflet cannot initialize', async () => {
  vi.spyOn(L, 'map').mockImplementationOnce(() => { throw new Error('Map initialization failed') })
  const wrapper = await mountSuspended(TourMap, { props: { stops: [current] } })
  expect(wrapper.get('[aria-label="Tourkarte"]').element.style.display).toBe('none')
  expect(wrapper.find('[aria-label="Route und Standort anzeigen"]').exists()).toBe(false)
  expect(wrapper.get('[role="status"]').text()).toBe('Die Karte ist zurzeit nicht vollständig verfügbar.')
})
