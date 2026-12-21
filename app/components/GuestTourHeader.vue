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
        <template v-if="current"><strong>Aktuelle Station:</strong> {{ current.label }}</template>
        <template v-else>Keine weiteren Stationen</template>
      </p>
      <p v-if="offline" class="mt-1 text-sm text-error" role="status">Verbindung unterbrochen. Letzter geladener Stand.</p>
      <p v-else-if="tour.status === 'active'" class="mt-1 text-sm text-muted">
        <template v-if="!tour.location">Warte auf Standort</template>
        <template v-else>
          <strong v-if="stale">Standort nicht aktuell · </strong>Vor {{ locationAge(tour.location.recordedAt, now) }} aktualisiert
        </template>
      </p>
    </div>
  </header>
</template>
