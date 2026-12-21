import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { useNuxtApp } from '#imports'
import HomeScreenInstall from '~/components/HomeScreenInstall.vue'

const storageKey = 'tannen-tracker:install-section'

function installButton(panel) {
  const bodyId = panel.get('h2 button').attributes('aria-controls')
  return panel.get(`[id="${bodyId}"]`).get('button')
}

beforeEach(() => {
  const { $homeScreenInstall } = useNuxtApp()
  $homeScreenInstall.prompt.value = undefined
  $homeScreenInstall.installed.value = false
  vi.spyOn(window, 'matchMedia').mockReturnValue(Object.assign(new EventTarget(), { matches: false }))
})

test('HomeScreenInstall starts expanded on Safari, opens instructions, and remembers disclosure', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone')
  const panel = await mountSuspended(HomeScreenInstall)
  const heading = panel.get('h2 button')
  expect(heading.attributes('aria-expanded')).toBe('true')

  const action = installButton(panel)
  const instructions = panel.get(`[id="${action.attributes('aria-controls')}"]`)
  expect(action.attributes('aria-expanded')).toBe('false')
  expect(instructions.element.style.display).toBe('none')
  await action.trigger('click')
  expect(action.attributes('aria-expanded')).toBe('true')
  expect(instructions.element.style.display).toBe('')
  expect(instructions.text()).toContain('Zum Home-Bildschirm')

  await heading.trigger('click')
  expect(window.localStorage.getItem(storageKey)).toBe('collapsed')
  panel.unmount()
  const reopened = await mountSuspended(HomeScreenInstall)
  expect(reopened.get('h2 button').attributes('aria-expanded')).toBe('false')
})

test('HomeScreenInstall reacts to the native prompt and disappears after acceptance', async () => {
  const panel = await mountSuspended(HomeScreenInstall)
  expect(panel.find('h2').exists()).toBe(false)

  const requestInstall = vi.fn().mockResolvedValue({ outcome: 'accepted' })
  const event = new Event('beforeinstallprompt', { cancelable: true })
  Object.assign(event, { prompt: requestInstall })
  window.dispatchEvent(event)
  await nextTick()
  expect(event.defaultPrevented).toBe(true)
  await installButton(panel).trigger('click')
  await flushPromises()
  expect(requestInstall).toHaveBeenCalledOnce()
  expect(panel.find('h2').exists()).toBe(false)
})

test('HomeScreenInstall hides when the display mode switches to standalone', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone')
  const media = window.matchMedia('(display-mode: standalone)')
  const panel = await mountSuspended(HomeScreenInstall)
  expect(panel.find('h2').exists()).toBe(true)
  media.matches = true
  media.dispatchEvent(new Event('change'))
  await nextTick()
  expect(panel.find('h2').exists()).toBe(false)
})
