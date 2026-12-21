<script setup lang="ts">
import type { AdminTour, TourAction } from '#shared/types/tour'

const props = defineProps<{
  tour: Pick<AdminTour, 'stops' | 'currentStopId' | 'nextStopId' | 'canUndoStart' | 'canUndoAdvance'>
  busy: boolean
}>()
const emit = defineEmits<{ action: [action: Exclude<TourAction, 'start'>] }>()
const currentStop = computed(() => props.tour.stops.find(stop => stop.id === props.tour.currentStopId))
const undoAction = computed(() => props.tour.canUndoStart ? 'undo-start' : 'undo-advance')
const undoLabel = computed(() => props.tour.canUndoStart ? 'Tourstart rückgängig machen' : 'Stationswechsel rückgängig machen')
</script>

<template>
  <div class="grid min-h-11 grid-cols-[2.75rem_minmax(0,1fr)_5.75rem] items-center gap-2 sm:grid-cols-[5.75rem_minmax(0,1fr)_5.75rem]" role="group" aria-label="Toursteuerung">
    <UTooltip v-if="tour.canUndoStart || tour.canUndoAdvance" :text="undoLabel">
      <UButton class="col-start-1 row-start-1 size-11 justify-center" :disabled="busy" color="neutral" variant="ghost" :aria-label="undoLabel" @click="emit('action', undoAction)">
        <svg aria-hidden="true" class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m9 13-5-5 5-5M4 8h10a6 6 0 0 1 0 12h-2" />
        </svg>
      </UButton>
    </UTooltip>
    <div v-if="tour.currentStopId" class="col-start-2 row-start-1 text-center wrap-anywhere">
      <p class="muted">Aktuelle Station</p>
      <p class="text-sm text-highlighted">{{ currentStop?.label }}</p>
    </div>
    <div v-if="tour.currentStopId" class="col-start-3 row-start-1 flex items-center gap-1">
      <UTooltip text="Überspringen">
        <UButton class="size-11 justify-center" :disabled="busy" color="neutral" variant="outline" aria-label="Überspringen" @click="emit('action', 'skip')">
          <svg aria-hidden="true" class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m5 5 10 7-10 7ZM19 5v14" />
          </svg>
        </UButton>
      </UTooltip>
      <UTooltip text="Nächste Station">
        <UButton class="size-11 justify-center" :disabled="busy" aria-label="Nächste Station" @click="emit('action', 'advance')">
          <svg aria-hidden="true" class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M5 12h14m-7-7 7 7-7 7" />
          </svg>
        </UButton>
      </UTooltip>
    </div>
    <UPopover v-else-if="!tour.nextStopId" :content="{ align: 'end' }">
      <UButton
        class="col-start-2 col-end-4 row-start-1 min-h-11 justify-self-end whitespace-nowrap"
        size="sm" :disabled="busy" color="error" variant="outline"
      >
        Tour beenden
      </UButton>
      <template #content="{ close }">
        <div class="stack w-72 max-w-[calc(100vw-2rem)] p-4">
          <h3 class="font-semibold">Tour beenden?</h3>
          <p class="muted">Der Live-Standort wird nicht mehr geteilt.</p>
          <div class="actions justify-end">
            <UButton color="neutral" variant="ghost" @click="close">Abbrechen</UButton>
            <UButton :disabled="busy" color="error" @click="close(); emit('action', 'finish')">Tour beenden</UButton>
          </div>
        </div>
      </template>
    </UPopover>
  </div>
</template>
