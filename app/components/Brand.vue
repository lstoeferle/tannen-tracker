<script setup lang="ts">
import trackerIcon from '~/assets/icons/tannen-tracker-icon.svg'

defineProps<{ height: number }>()
</script>

<template>
  <div
    class="inline-grid grid-cols-[auto_auto] items-center gap-x-2 text-left align-middle"
    :style="{ fontSize: `${height * 0.35}px` }"
    role="img"
    aria-label="Tannen-Tracker"
  >
    <img :src="trackerIcon" alt="" :width="height" :height="height">
    <div class="leading-none tracking-tight" aria-hidden="true">
      <span class="block font-bold text-success">Tannen</span>
      <span class="block font-medium text-toned">Tracker</span>
    </div>
  </div>
</template>
