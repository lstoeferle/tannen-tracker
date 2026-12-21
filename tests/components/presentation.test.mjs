import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, test } from 'vitest'
import AppIcon from '~/components/AppIcon.vue'
import Brand from '~/components/Brand.vue'
import CollapsibleSection from '~/components/CollapsibleSection.vue'
import PageLoader from '~/components/PageLoader.vue'
import SectionTitle from '~/components/SectionTitle.vue'
import TourStatusBadge from '~/components/TourStatusBadge.vue'
import TourStopStatusBadge from '~/components/TourStopStatusBadge.vue'

test('AppIcon links to the requested sprite symbol and is decorative', async () => {
  const icon = await mountSuspended(AppIcon, { props: { name: 'plus' } })
  expect(icon.get('svg').attributes('aria-hidden')).toBe('true')
  expect(icon.get('svg').attributes('focusable')).toBe('false')
  expect(icon.get('use').attributes('href')).toMatch(/#plus$/)
})

test('Brand exposes one accessible name and sizes the decorative image', async () => {
  const brand = await mountSuspended(Brand, { props: { height: 80 } })
  expect(brand.get('[role="img"]').attributes('aria-label')).toBe('Tannen-Tracker')
  expect(brand.get('img').attributes()).toMatchObject({ alt: '', width: '80', height: '80' })
  await brand.setProps({ height: 48 })
  expect(brand.get('img').attributes('height')).toBe('48')
})

test('SectionTitle supports a heading or inline text and forwards its icon', async () => {
  const title = await mountSuspended(SectionTitle, {
    props: { icon: 'trash' },
    slots: { default: 'Tour löschen' },
  })
  expect(title.get('h2').text()).toBe('Tour löschen')
  await title.setProps({ as: 'span', iconClass: 'text-error' })
  expect(title.find('h2').exists()).toBe(false)
  expect(title.get('svg').classes()).toContain('text-error')
  expect(title.get('use').attributes('href')).toMatch(/#trash$/)
})

test('PageLoader announces loading and supports a custom text-only state', async () => {
  const loader = await mountSuspended(PageLoader)
  expect(loader.get('[role="status"]').text()).toBe('Seite wird geladen …')
  expect(loader.get('img').attributes('alt')).toBe('')
  await loader.setProps({ label: 'Karte wird geladen …', hideIcon: true })
  expect(loader.get('[role="status"]').text()).toBe('Karte wird geladen …')
  expect(loader.find('img').exists()).toBe(false)
})

test('CollapsibleSection toggles its controlled body and preserves its slot content', async () => {
  const section = await mountSuspended(CollapsibleSection, {
    props: { heading: 'h1', modelValue: false },
    slots: { header: 'Tourdetails', body: '<input aria-label="Tourname">' },
  })
  const toggle = section.get('h1 button')
  const bodyId = toggle.attributes('aria-controls')
  const body = section.get(`[id="${bodyId}"]`)
  expect(toggle.attributes('aria-expanded')).toBe('false')
  expect(body.attributes('inert')).toBeDefined()

  await toggle.trigger('click')
  expect(section.emitted('update:modelValue')).toEqual([[true]])
  await section.setProps({ modelValue: true })
  expect(toggle.attributes('aria-expanded')).toBe('true')
  expect(body.attributes('inert')).toBeUndefined()
  const input = body.get('input')
  await input.setValue('Abendrunde')
  await toggle.trigger('click')
  expect(section.emitted('update:modelValue').at(-1)).toEqual([false])
  await section.setProps({ modelValue: false })
  expect(body.get('input').element.value).toBe('Abendrunde')
})

test.each([
  ['planned', 'Geplant'],
  ['active', 'Läuft'],
  ['finished', 'Abgeschlossen'],
])('TourStatusBadge renders the German label for %s', async (status, label) => {
  const badge = await mountSuspended(TourStatusBadge, { props: { status } })
  expect(badge.text()).toBe(label)
})

test.each([
  ['current', 'Aktuell'],
  ['visited', 'Besucht'],
  ['skipped', 'Übersprungen'],
])('TourStopStatusBadge renders %s and omits the pending badge', async (status, label) => {
  const badge = await mountSuspended(TourStopStatusBadge, { props: { status } })
  expect(badge.text()).toBe(label)
  await badge.setProps({ status: 'pending' })
  expect(badge.text()).toBe('')
})
