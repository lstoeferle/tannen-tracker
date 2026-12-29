<script setup lang="ts">
import type { GuestTour, TourStop } from '#shared/types/tour'
import TourStopStatusBadge from '~/components/TourStopStatusBadge.vue'

const props = defineProps<{ tour: GuestTour }>()
const emit = defineEmits<{ select: [stop: TourStop] }>()
const completedStops = computed(() => props.tour.stops.filter(isCompleted).length)

function isCompleted(stop: TourStop) {
  return stop.status === 'visited' || stop.status === 'skipped'
}
</script>

<template>
  <div role="region" :aria-label="$t('guest.stationsRegion')" tabindex="0">
    <div class="border-t border-default p-3">
      <div class="mb-3 space-y-2 px-2">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base">{{ $t('stations.title') }}</h2>
          <span class="text-sm text-muted tabular-nums">{{ completedStops }}/{{ tour.stops.length }}</span>
        </div>
        <progress
          class="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-accented
            [&::-webkit-progress-bar]:bg-accented [&::-webkit-progress-value]:bg-success [&::-moz-progress-bar]:bg-success"
          :value="completedStops"
          :max="tour.stops.length || 1"
          :aria-hidden="!tour.stops.length"
          :aria-label="$t('guest.completedStations')"
        />
      </div>
      <ol v-if="tour.stops.length" class="divide-y divide-default">
        <li
          v-for="(stop, index) in tour.stops"
          :key="stop.id"
          :aria-current="stop.id === tour.currentStopId ? 'step' : undefined"
          class="py-0.5"
        >
          <button
            type="button"
            class="flex min-h-12 w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2 text-start hover:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            :class="{
              'bg-success/10': stop.id === tour.currentStopId,
              'opacity-65 hover:opacity-100 focus-visible:opacity-100': isCompleted(stop),
            }"
            @click="emit('select', stop)"
          >
            <span
              aria-hidden="true"
              class="grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums"
              :class="{
                'bg-success/15 text-success': stop.id === tour.currentStopId,
                'bg-elevated/50 text-muted': isCompleted(stop),
                'bg-elevated text-toned': stop.id !== tour.currentStopId && !isCompleted(stop),
              }"
            >
              {{ index + 1 }}
            </span>
            <span
              class="min-w-0 flex-1 wrap-anywhere text-sm"
              :class="isCompleted(stop) ? 'text-muted line-through' : 'font-medium'"
            >
              {{ stop.label }}
            </span>
            <TourStopStatusBadge :status="stop.status" />
          </button>
        </li>
      </ol>
      <p v-else class="px-2 py-3 text-sm text-muted">{{ $t('guest.noStations') }}</p>
    </div>
  </div>
</template>
