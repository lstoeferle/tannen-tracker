import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, test, vi } from 'vitest'
import { h } from 'vue'
import BottomSheet from '~/components/BottomSheet.vue'

const slots = {
  default: ({ headerAttrs, contentAttrs }) => [
    h('header', headerAttrs, 'Tour'),
    h('div', { ...contentAttrs, 'data-content': '' }, 'Stationen'),
  ],
}

test('BottomSheet reports its height and makes collapsed content inert', async () => {
  const disconnect = vi.fn()
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect = disconnect
  })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 182.3 })
  const sheet = await mountSuspended(BottomSheet, { props: { modelValue: false }, slots })
  const content = sheet.get('[data-content]')
  expect(sheet.emitted('resize')).toEqual([[183]])
  expect(content.attributes('inert')).toBeDefined()
  expect(content.element.style.maxHeight).toBe('0px')

  await sheet.setProps({ modelValue: true })
  expect(content.attributes('inert')).toBeUndefined()
  expect(content.element.style.maxHeight).toBe('')
  sheet.unmount()
  expect(disconnect).toHaveBeenCalledOnce()
})

test('BottomSheet responds to a vertical touch drag on the header, not mouse or horizontal gestures', async () => {
  const sheet = await mountSuspended(BottomSheet, { props: { modelValue: true }, slots })
  const header = sheet.get('header')
  const pointer = { pointerId: 1, isPrimary: true, clientX: 10, clientY: 10, pointerType: 'touch' }
  await header.trigger('pointerdown', { ...pointer, pointerType: 'mouse' })
  await header.trigger('pointerup', { ...pointer, pointerType: 'mouse', clientY: 70 })
  await header.trigger('pointerdown', pointer)
  await header.trigger('pointerup', { ...pointer, clientX: 90, clientY: 65 })
  expect(sheet.emitted('update:modelValue')).toBeUndefined()

  await header.trigger('pointerdown', pointer)
  await header.trigger('pointermove', { ...pointer, clientY: 45 })
  await header.trigger('pointerup', { ...pointer, clientY: 70 })
  expect(sheet.emitted('update:modelValue')).toEqual([[false]])

  await sheet.setProps({ modelValue: false })
  await header.trigger('pointerdown', { ...pointer, clientY: 70 })
  await header.trigger('pointerup', pointer)
  expect(sheet.emitted('update:modelValue')).toEqual([[false], [true]])
})

test('BottomSheet allows scrolling before it handles a downward drag from the top of its content', async () => {
  const sheet = await mountSuspended(BottomSheet, { props: { modelValue: true }, slots })
  const content = sheet.get('[data-content]')
  const start = { identifier: 1, clientX: 10, clientY: 10 }
  const end = { ...start, clientY: 65 }
  const drag = async () => {
    await content.trigger('touchstart', { touches: [start] })
    await content.trigger('touchmove', { touches: [end] })
    await content.trigger('touchend', { changedTouches: [end] })
  }
  content.element.scrollTop = 50
  await drag()
  expect(sheet.emitted('update:modelValue')).toBeUndefined()
  content.element.scrollTop = 0
  await drag()
  expect(sheet.emitted('update:modelValue')).toEqual([[false]])
})
