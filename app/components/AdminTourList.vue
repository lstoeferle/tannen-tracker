<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { TourStop } from '#shared/types/tour'
import AppIcon from '~/components/AppIcon.vue'
import TourStopStatusBadge from '~/components/TourStopStatusBadge.vue'

const { t } = useI18n()
const props = defineProps<{ stops: TourStop[], order: number[], editable: boolean, disabled: boolean, savingOrder: boolean }>()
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
    { label: t('stations.editAction'), onSelect: () => { editOnClose = stop.id } },
    { label: t('stations.removeAction'), color: 'error', onSelect: () => emit('remove', stop) },
  ]
}

function onStationMenuClose(event: Event, stop: TourStop) {
  if (editOnClose !== stop.id) return
  editOnClose = undefined
  event.preventDefault()
  emit('edit', stop)
}

function moveStop(id: number, to: number) {
  if (!canSort.value || props.disabled) return
  const from = props.order.indexOf(id)
  if (from < 0 || to < 0 || to >= props.order.length || from === to) return

  const next = [...props.order]
  next.splice(from, 1)
  next.splice(to, 0, id)
  const stop = props.stops.find(stop => stop.id === id)
  const position = orderedStops.value.findIndex(stop => stop.id === props.order[to]) + 1
  if (stop) announcement.value = t('stations.position', { label: stop.label, position, total: props.stops.length })
  emit('reorder', next)
}

async function moveWithKeyboard(event: KeyboardEvent, id: number, direction: number) {
  if (dragged.value || props.disabled) return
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
  if (!event.isPrimary || event.button !== 0 || props.disabled || dragged.value) return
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

watch(() => props.disabled, disabled => {
  if (disabled && dragged.value) cancelDrag()
})

onBeforeUnmount(() => {
  if (dragged.value) cancelDrag()
})
</script>

<template>
  <div class="stack">
    <p v-if="canSort" :id="instructionsId" class="muted">
      {{ $t('stations.sortHelp') }}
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
          type="button" class="grid size-11 shrink-0 touch-none select-none place-items-center rounded-lg text-muted"
          :class="disabled ? 'cursor-not-allowed opacity-50' : 'cursor-grab hover:bg-elevated active:cursor-grabbing'"
          :aria-disabled="disabled" :aria-label="$t('stations.move', { label: stop.label })" :aria-describedby="instructionsId"
          @pointerdown="startDrag($event, stop.id)" @pointermove="trackPointer" @pointerup="drop"
          @pointercancel="cancelDrag" @lostpointercapture="cancelDrag"
          @keydown.up.prevent="moveWithKeyboard($event, stop.id, -1)"
          @keydown.down.prevent="moveWithKeyboard($event, stop.id, 1)"
          @keydown.esc="cancelDrag"
        >
          <AppIcon name="drag-handle" class="size-5" />
        </button>
        <div class="min-w-0 flex-1 wrap-anywhere">
          <strong>{{ index + 1 }}. {{ stop.label }}</strong>
        </div>
        <TourStopStatusBadge :status="stop.status" />
        <UDropdownMenu
          v-if="editable && stop.status === 'pending'"
          :items="stationActions(stop)" :disabled="disabled"
          :content="{ align: 'end', onCloseAutoFocus: event => onStationMenuClose(event, stop) }"
        >
          <UButton
            class="size-11 shrink-0 justify-center" color="neutral" variant="ghost" :disabled="disabled"
            :aria-label="$t('stations.actions', { label: stop.label })"
          >
            <AppIcon name="more" class="size-5" />
          </UButton>
        </UDropdownMenu>
      </li>
    </ol>
    <p v-else class="muted">{{ $t('stations.empty') }}</p>
    <p v-if="savingOrder" class="muted" role="status">{{ $t('stations.savingOrder') }}</p>
  </div>
</template>
