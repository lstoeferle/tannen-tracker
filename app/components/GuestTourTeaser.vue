<script setup lang="ts">
import { plannedStartTimestamp } from '#shared/utils/tour-time'

import GuestTourScreen from '~/components/GuestTourScreen.vue'
import TourCountdown from '~/components/TourCountdown.vue'

const props = defineProps<{
  tourName: string
  groupSize: number | null
  plannedDate: string
  plannedTime: string | null
  now: number
  offline: boolean
}>()
const emit = defineEmits<{ showMap: [] }>()

const start = computed(() => plannedStartTimestamp(props.plannedDate, props.plannedTime))
</script>

<template>
  <GuestTourScreen :tour-name="tourName" :group-size="groupSize" message="Die Tour hat noch nicht begonnen.">
    <div class="space-y-2">
      <div>
        <p>Geplanter Start</p>
        <p class="text-sm text-muted">{{ plannedStart(plannedDate, plannedTime) }}</p>
      </div>
      <template v-if="start !== null">
        <TourCountdown v-if="now < start" :starts-at="start" :now="now" />
        <p v-else class="inline-block rounded-full bg-success/10 px-3 py-1 text-sm font-semibold text-success" role="status">
          Startet in Kürze!
        </p>
      </template>
    </div>
    <UButton @click="emit('showMap')">Karte anzeigen</UButton>
    <p v-if="offline" class="text-error" role="status">Verbindung unterbrochen. Wir versuchen es erneut.</p>
  </GuestTourScreen>
</template>
