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
const { plannedStart } = useTourDisplay()
</script>

<template>
  <GuestTourScreen :tour-name="tourName" :group-size="groupSize" :message="$t('guest.notStarted')">
    <div class="space-y-2">
      <div>
        <p>{{ $t('guest.plannedStart') }}</p>
        <p class="text-sm text-muted">{{ plannedStart(plannedDate, plannedTime) }}</p>
      </div>
      <template v-if="start !== null">
        <TourCountdown v-if="now < start" :starts-at="start" :now="now" />
        <p v-else class="inline-block rounded-full bg-success/10 px-3 py-1 text-sm font-semibold text-success" role="status">
          {{ $t('guest.startingSoon') }}
        </p>
      </template>
    </div>
    <UButton @click="emit('showMap')">{{ $t('guest.showMap') }}</UButton>
    <p v-if="offline" class="text-error" role="status">{{ $t('guest.reconnecting') }}</p>
  </GuestTourScreen>
</template>
