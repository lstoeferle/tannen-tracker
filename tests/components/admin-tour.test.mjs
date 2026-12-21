import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import AdminTourControls from '~/components/AdminTourControls.vue'
import AdminTourList from '~/components/AdminTourList.vue'
import TourDetailsForm from '~/components/TourDetailsForm.vue'

const stops = [
  { id: 1, label: 'Marktplatz', latitude: 52.51, longitude: 13.40, status: 'visited' },
  { id: 2, label: 'Brunnen', latitude: 52.52, longitude: 13.41, status: 'current' },
  { id: 3, label: 'Kirche', latitude: 52.53, longitude: 13.42, status: 'pending' },
]

test('AdminTourControls emits station actions and switches between the two undo actions', async () => {
  const tour = { stops, currentStopId: 2, nextStopId: 3, canUndoStart: false, canUndoAdvance: true }
  const controls = await mountSuspended(AdminTourControls, {
    props: { tour, busy: false },
    global: { stubs: { UTooltip: { template: '<slot />' } } },
  })
  expect(controls.text()).toContain('Brunnen')
  await controls.get('[aria-label="Nächste Station"]').trigger('click')
  await controls.get('[aria-label="Überspringen"]').trigger('click')
  await controls.get('[aria-label="Stationswechsel rückgängig machen"]').trigger('click')
  await controls.setProps({ tour: { ...tour, canUndoStart: true, canUndoAdvance: false } })
  const undoStart = controls.get('[aria-label="Tourstart rückgängig machen"]')
  await undoStart.trigger('click')
  await controls.setProps({ busy: true })
  expect(undoStart.attributes('disabled')).toBeDefined()
  await undoStart.trigger('click')
  expect(controls.emitted('action')).toEqual([['advance'], ['skip'], ['undo-advance'], ['undo-start']])
})

test('AdminTourControls requires confirmation before finishing', async () => {
  const close = vi.fn()
  const controls = await mountSuspended(AdminTourControls, {
    props: {
      tour: { stops, currentStopId: null, nextStopId: null, canUndoStart: false, canUndoAdvance: false },
      busy: false,
    },
    global: {
      stubs: {
        UPopover: {
          data: () => ({ open: false }),
          methods: { close() { this.open = false; close() } },
          template: '<div><div @click="open = true"><slot /></div><slot v-if="open" name="content" :close="close" /></div>',
        },
      },
    },
  })
  const trigger = controls.get('button')
  await trigger.trigger('click')
  expect(controls.emitted('action')).toBeUndefined()
  expect(controls.get('h3').text()).toBe('Tour beenden?')
  await controls.findAll('button').find(button => button.text() === 'Abbrechen').trigger('click')
  expect(controls.emitted('action')).toBeUndefined()
  await trigger.trigger('click')
  await controls.findAll('button').at(-1).trigger('click')
  expect(close).toHaveBeenCalledTimes(2)
  expect(controls.emitted('action')).toEqual([['finish']])
})

test('AdminTourList keeps completed stops fixed and announces a keyboard reorder', async () => {
  const list = await mountSuspended(AdminTourList, {
    props: { stops, order: [3, 2], editable: true, disabled: false, savingOrder: false },
  })
  expect(list.findAll('li strong').map(label => label.text())).toEqual(['1. Marktplatz', '2. Kirche', '3. Brunnen'])
  expect(list.get('li:first-child').find('button').exists()).toBe(false)
  expect(list.find('[aria-label="Aktionen für Brunnen"]').exists()).toBe(false)
  const handle = list.get('[aria-label="Kirche verschieben"]')
  await handle.trigger('keydown', { key: 'ArrowUp' })
  expect(list.emitted('reorder')).toBeUndefined()
  await handle.trigger('keydown', { key: 'ArrowDown' })
  expect(list.emitted('reorder')).toEqual([[[2, 3]]])
  expect(list.get('[role="status"]').text()).toBe('Kirche: Position 3 von 3.')

  await list.setProps({ disabled: true, savingOrder: true })
  expect(handle.attributes('aria-disabled')).toBe('true')
  expect(list.get('[aria-label="Aktionen für Kirche"]').attributes('disabled')).toBeDefined()
  expect(list.text()).toContain('Reihenfolge wird gespeichert')
  await handle.trigger('keydown', { key: 'ArrowDown' })
  expect(list.emitted('reorder')).toHaveLength(1)
  await flushPromises()
})

test('AdminTourList emits remove immediately but waits for the menu to close before editing', async () => {
  const list = await mountSuspended(AdminTourList, {
    props: { stops, order: [2, 3], editable: true, disabled: false, savingOrder: false },
    global: {
      stubs: {
        UDropdownMenu: {
          props: ['items', 'content'],
          template: `
            <div>
              <slot />
              <button v-for="item in items" :key="item.label" @click="item.onSelect()">{{ item.label }}</button>
              <button @click="content.onCloseAutoFocus($event)">Menü schließen</button>
            </div>`,
        },
      },
    },
  })
  const menuButton = text => list.findAll('button').find(button => button.text() === text)
  await menuButton('Bearbeiten').trigger('click')
  expect(list.emitted('edit')).toBeUndefined()
  await menuButton('Menü schließen').trigger('click')
  expect(list.emitted('edit')).toEqual([[stops[2]]])
  await menuButton('Entfernen').trigger('click')
  expect(list.emitted('remove')).toEqual([[stops[2]]])
})

test('TourDetailsForm edits the model, keeps a cleared group size null, and emits save', async () => {
  const details = { name: 'Abendrunde', plannedDate: '2026-12-10', plannedTime: '09:05', groupSize: 12 }
  const form = await mountSuspended(TourDetailsForm, {
    props: { modelValue: details, busy: false, button: 'Speichern' },
  })
  await form.get('input[maxlength="120"]').setValue('Winterrunde')
  await form.get('input[type="number"]').setValue('5')
  expect(details).toMatchObject({ name: 'Winterrunde', groupSize: 5 })
  await form.get('input[type="number"]').setValue('')
  expect(details.groupSize).toBeNull()
  await form.get('form').trigger('submit')
  expect(form.emitted('save')).toEqual([[]])

  await form.setProps({ busy: true })
  expect(form.findAll('input').every(input => input.element.disabled)).toBe(true)
  await form.setProps({ busy: false, readonly: true })
  expect(form.findAll('input').every(input => input.element.readOnly)).toBe(true)
  expect(form.find('button[type="submit"]').exists()).toBe(false)
  await form.get('form').trigger('submit')
  await form.setProps({ readonly: false, hideSubmit: true })
  expect(form.find('button[type="submit"]').exists()).toBe(false)
  await form.get('form').trigger('submit')
  expect(form.emitted('save')).toHaveLength(1)
})
