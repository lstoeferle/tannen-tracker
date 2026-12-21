import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import LiveLocationSetup from '~/components/LiveLocationSetup.vue'

const { execute, addToast, useFetchMock } = vi.hoisted(() => ({
  execute: vi.fn(),
  addToast: vi.fn(),
  useFetchMock: vi.fn(),
}))
mockNuxtImport('useFetch', () => useFetchMock)
mockNuxtImport('useToast', () => () => ({ add: addToast }))

const data = ref()
const status = ref('idle')

beforeEach(() => {
  data.value = undefined
  status.value = 'idle'
  execute.mockReset()
  addToast.mockReset()
  useFetchMock.mockReset().mockReturnValue({ data, status, execute })
})

test('LiveLocationSetup fetches on expansion, shows errors, and lets the user retry', async () => {
  const panel = await mountSuspended(LiveLocationSetup)
  const heading = panel.get('h2 button')
  expect(heading.attributes('aria-expanded')).toBe('false')
  expect(execute).not.toHaveBeenCalled()
  expect(useFetchMock.mock.calls[0].slice(0, 2)).toEqual([
    '/api/admin/tracking-setup', expect.objectContaining({ immediate: false }),
  ])

  await heading.trigger('click')
  expect(heading.attributes('aria-expanded')).toBe('true')
  expect(execute).toHaveBeenCalledWith({ dedupe: 'defer' })
  expect(panel.get('[role="status"]').text()).toContain('werden geladen')

  status.value = 'error'
  await nextTick()
  expect(panel.get('[role="alert"]').text()).toContain('konnten nicht geladen werden')
  await panel.findAll('button').find(button => button.text() === 'Erneut versuchen').trigger('click')
  expect(execute).toHaveBeenCalledTimes(2)

  data.value = { enabled: false }
  status.value = 'success'
  await nextTick()
  expect(panel.text()).toContain('Live-Tracking ist auf diesem Server noch nicht eingerichtet')
  expect(panel.find('input').exists()).toBe(false)
  await heading.trigger('click')
  await heading.trigger('click')
  expect(execute).toHaveBeenCalledTimes(2)
})

test('LiveLocationSetup opens from its hash and copies the endpoint with success or failure feedback', async () => {
  const url = 'http://localhost:3000/api/tracking/location'
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce()
    .mockRejectedValueOnce(new Error('Clipboard unavailable'))
  execute.mockImplementation(() => {
    data.value = { enabled: true, url, username: 'tourleitung' }
    status.value = 'success'
  })
  const panel = await mountSuspended(LiveLocationSetup, { route: '/admin#live-standort' })
  expect(panel.get('h2 button').attributes('aria-expanded')).toBe('true')
  expect(panel.get('input').element.value).toBe(url)
  expect(panel.get('input').element.readOnly).toBe(true)
  expect(panel.text()).toContain('tourleitung')
  expect(panel.text()).toContain('nur für lokale Tests')

  const copy = panel.get('[aria-label="Tracking-URL kopieren"]')
  await copy.trigger('click')
  await flushPromises()
  expect(writeText).toHaveBeenCalledWith(url)
  expect(addToast).toHaveBeenLastCalledWith({ title: 'Tracking-URL kopiert', color: 'success' })
  await copy.trigger('click')
  await flushPromises()
  expect(addToast).toHaveBeenLastCalledWith(expect.objectContaining({ color: 'error' }))
})
