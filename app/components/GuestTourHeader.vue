<script setup lang="ts">
import type { GuestTour } from '#shared/types/tour'
import TourStatusBadge from '~/components/TourStatusBadge.vue'

const props = defineProps<{
  tour: GuestTour
  titleId: string
  showHandle?: boolean
  offline: boolean
  stale: boolean
  now: number
}>()
const current = computed(() => props.tour.stops.find(stop => stop.id === props.tour.currentStopId))
const { groupSizeLabel, locationAge } = useTourDisplay()
</script>

<template>
  <header>
    <div v-if="showHandle" aria-hidden="true" class="grid h-11 place-items-center">
      <span class="h-1 w-10 rounded-full bg-inverted/30" />
    </div>
    <div class="px-4 pb-3">
      <div class="flex items-start justify-between gap-3">
        <h1 :id="titleId" class="min-w-0 line-clamp-2 text-lg leading-tight sm:text-xl">{{ tour.name }}</h1>
        <TourStatusBadge :status="tour.status" />
      </div>
      <p v-if="tour.groupSize != null" class="mt-1 text-sm text-muted">{{ groupSizeLabel(tour.groupSize) }}</p>
      <p v-if="tour.status === 'active'" class="mt-1 truncate text-sm text-muted">
        <i18n-t v-if="current" keypath="guest.currentStation" scope="global">
          <template #label><strong>{{ $t('guest.currentStationLabel') }}</strong></template>
          <template #station>{{ current.label }}</template>
        </i18n-t>
        <template v-else>{{ $t('guest.noNextStop') }}</template>
      </p>
      <p v-if="offline" class="mt-1 text-sm text-error" role="status">{{ $t('guest.offlineSnapshot') }}</p>
      <p v-else-if="tour.status === 'active'" class="mt-1 text-sm text-muted">
        <template v-if="!tour.location">{{ $t('location.waiting') }}</template>
        <template v-else>
          <strong v-if="stale">{{ $t('location.stale') }} · </strong>
          {{ $t('location.updated', { age: locationAge(tour.location.recordedAt, now) }) }}
        </template>
      </p>
    </div>
  </header>
</template>
