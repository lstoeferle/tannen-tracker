<script setup lang="ts">
const props = defineProps<{
  startsAt: number
  now: number
}>()

const minutesLeft = computed(() => Math.ceil((props.startsAt - props.now) / 60_000))
const units = computed(() => [
  { label: 'Tage', value: Math.floor(minutesLeft.value / 1440) },
  { label: 'Stunden', value: Math.floor(minutesLeft.value / 60) % 24 },
  { label: 'Minuten', value: minutesLeft.value % 60 },
])
</script>

<template>
  <div
    v-if="minutesLeft > 0"
    class="mx-auto grid max-w-xs grid-cols-3 gap-x-3"
    role="timer"
    aria-label="Zeit bis zum geplanten Start"
  >
    <div v-for="{ label, value } in units" :key="label">
      <div class="text-2xl font-semibold text-success tabular-nums">{{ value }}</div>
      <div class="text-sm text-muted">{{ label }}</div>
    </div>
  </div>
</template>
