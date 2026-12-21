<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { TourStop } from '#shared/types/tour'
import TourStopStatusBadge from '~/components/TourStopStatusBadge.vue'

const props = defineProps<{ stops: TourStop[], order: number[], editable: boolean, busy: boolean, savingOrder: boolean }>()
const emit = defineEmits<{ edit: [stop: TourStop], remove: [stop: TourStop], reorder: [stopIds: number[]] }>()
const list = useTemplateRef<HTMLOListElement>('list')
const instructionsId = useId()
const canSort = computed(() => props.editable && props.order.length > 1)
const sortableIds = computed(() => new Set(props.order))
const orderedStops = computed(() => {
  const byId = new Map(props.stops.map(stop => [stop.id, stop]))
  const sorted = props.order.map(id => byId.get(id))
  let index = 0
  return props.stops.map(stop => sortableIds.value.has(stop.id) ? sorted[index++] ?? stop : stop)
})

const dragged = shallowRef<{ id: number, pointerId: number }>()
const target = ref<number>()
const announcement = ref('')
let pointerX = 0
let pointerY = 0
let scrollFrame = 0
let editOnClose: number | undefined

function stationActions(stop: TourStop): DropdownMenuItem[] {
  return [
    { label: 'Bearbeiten', onSelect: () => { editOnClose = stop.id } },
    { label: 'Entfernen', color: 'error', onSelect: () => emit('remove', stop) },
  ]
}

function onStationMenuClose(event: Event, stop: TourStop) {
  if (editOnClose !== stop.id) return
  editOnClose = undefined
  event.preventDefault()
  emit('edit', stop)
}

function moveStop(id: number, to: number) {
  if (!canSort.value || props.busy) return
  const from = props.order.indexOf(id)
  if (from < 0 || to < 0 || to >= props.order.length || from === to) return

  const next = [...props.order]
  next.splice(from, 1)
  next.splice(to, 0, id)
  const stop = props.stops.find(stop => stop.id === id)
  const position = orderedStops.value.findIndex(stop => stop.id === props.order[to]) + 1
  if (stop) announcement.value = `${stop.label}: Position ${position} von ${props.stops.length}.`
  emit('reorder', next)
}

async function moveWithKeyboard(event: KeyboardEvent, id: number, direction: number) {
  if (dragged.value || props.busy) return
  const handle = event.currentTarget as HTMLButtonElement
  moveStop(id, props.order.indexOf(id) + direction)
  await nextTick()
  handle.focus({ preventScroll: true })
  handle.scrollIntoView({ block: 'nearest' })
}

function updateTarget() {
  const row = document.elementFromPoint(pointerX, pointerY)?.closest<HTMLElement>('[data-sort-id]')
  const id = Number(row?.dataset.sortId)
  target.value = row && list.value?.contains(row) && sortableIds.value.has(id) ? id : undefined
}

function scrollDuringDrag() {
  const listBounds = list.value?.getBoundingClientRect()
  if (!dragged.value || !listBounds) return

  const edge = 56
  const scrollY = window.scrollY
  if (pointerX >= listBounds.left && pointerX <= listBounds.right) {
    if (pointerY < edge && listBounds.top < pointerY) window.scrollBy(0, -8)
    if (pointerY > window.innerHeight - edge && listBounds.bottom > pointerY) window.scrollBy(0, 8)
  }
  if (window.scrollY !== scrollY) updateTarget()
  scrollFrame = requestAnimationFrame(scrollDuringDrag)
}

function startDrag(event: PointerEvent, id: number) {
  if (!event.isPrimary || event.button !== 0 || props.busy || dragged.value) return
  const handle = event.currentTarget as HTMLButtonElement
  handle.setPointerCapture(event.pointerId)
  dragged.value = { id, pointerId: event.pointerId }
  trackPointer(event)
  scrollFrame = requestAnimationFrame(scrollDuringDrag)
}

function trackPointer(event: PointerEvent) {
  if (dragged.value?.pointerId !== event.pointerId) return
  pointerX = event.clientX
  pointerY = event.clientY
  updateTarget()
}

function cancelDrag() {
  cancelAnimationFrame(scrollFrame)
  dragged.value = undefined
  target.value = undefined
}

function drop(event: PointerEvent) {
  if (dragged.value?.pointerId !== event.pointerId) return
  trackPointer(event)
  if (target.value !== undefined) moveStop(dragged.value.id, props.order.indexOf(target.value))
  cancelDrag()
}

watch(() => props.busy, busy => {
  if (busy && dragged.value) cancelDrag()
})

onBeforeUnmount(() => {
  if (dragged.value) cancelDrag()
})
</script>

<template>
  <div class="stack border-t border-default pt-4">
    <h3 class="font-semibold">Stationen</h3>
    <p v-if="canSort" :id="instructionsId" class="muted">
      Ziehe die aktuelle und offene Stationen am Griff oder nutze die Pfeiltasten.
    </p>
    <p class="sr-only" role="status">{{ announcement }}</p>
    <ol v-if="orderedStops.length" ref="list" class="divide-y divide-default">
      <li
        v-for="(stop, index) in orderedStops" :key="stop.id"
        :data-sort-id="canSort && sortableIds.has(stop.id) ? stop.id : undefined"
        class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pe-2"
        :class="{
          '-ms-3': canSort && sortableIds.has(stop.id),
          'ps-2': !canSort || !sortableIds.has(stop.id),
          'opacity-60': dragged?.id === stop.id,
          'rounded-lg bg-primary/10 ring-2 ring-inset ring-primary': dragged && target === stop.id && dragged.id !== stop.id,
        }"
      >
        <button
          v-if="canSort && sortableIds.has(stop.id)"
          type="button" class="grid size-11 shrink-0 touch-none cursor-grab select-none place-items-center rounded-lg text-muted hover:bg-elevated active:cursor-grabbing"
          :aria-disabled="busy" :aria-label="`${stop.label} verschieben`" :aria-describedby="instructionsId"
          @pointerdown="startDrag($event, stop.id)" @pointermove="trackPointer" @pointerup="drop"
          @pointercancel="cancelDrag" @lostpointercapture="cancelDrag"
          @keydown.up.prevent="moveWithKeyboard($event, stop.id, -1)"
          @keydown.down.prevent="moveWithKeyboard($event, stop.id, 1)"
          @keydown.esc="cancelDrag"
        >
          <svg aria-hidden="true" class="size-5" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="9" cy="5" r="1.5" /><circle cx="15" cy="5" r="1.5" />
            <circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" />
            <circle cx="9" cy="19" r="1.5" /><circle cx="15" cy="19" r="1.5" />
          </svg>
        </button>
        <div class="min-w-0 flex-1 wrap-anywhere">
          <strong>{{ index + 1 }}. {{ stop.label }}</strong>
        </div>
        <TourStopStatusBadge :status="stop.status" />
        <UDropdownMenu
          v-if="editable && stop.status === 'pending'"
          :items="stationActions(stop)" :disabled="busy"
          :content="{ align: 'end', onCloseAutoFocus: event => onStationMenuClose(event, stop) }"
        >
          <UButton
            class="size-11 shrink-0 justify-center" color="neutral" variant="ghost" :disabled="busy"
            :aria-label="`Aktionen für ${stop.label}`"
          >
            <svg aria-hidden="true" class="size-5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="12" cy="19" r="2" />
            </svg>
          </UButton>
        </UDropdownMenu>
      </li>
    </ol>
    <p v-else class="muted">Noch keine Stationen.</p>
    <p v-if="savingOrder" class="muted" role="status">Reihenfolge wird gespeichert …</p>
  </div>
</template>
