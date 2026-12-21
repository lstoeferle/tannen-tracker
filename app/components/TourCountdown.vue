<script setup lang="ts">
const props = defineProps<{
  startsAt: number
  now: number
}>()

const minutesLeft = computed(() => Math.ceil((props.startsAt - props.now) / 60_000))
const units = computed(() => [
  { unit: 'days', value: Math.floor(minutesLeft.value / 1440) },
  { unit: 'hours', value: Math.floor(minutesLeft.value / 60) % 24 },
  { unit: 'minutes', value: minutesLeft.value % 60 },
])
</script>

<template>
  <div
    v-if="minutesLeft > 0"
    class="mx-auto grid max-w-xs grid-cols-3 gap-x-3"
    role="timer"
    :aria-label="$t('countdown.label')"
  >
    <div v-for="{ unit, value } in units" :key="unit">
      <div class="text-2xl font-semibold text-success tabular-nums">{{ $n(value) }}</div>
      <div class="text-sm text-muted">{{ $t(`countdown.${unit}`, value) }}</div>
    </div>
  </div>
</template>
