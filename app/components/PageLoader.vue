<script setup lang="ts">
import trackerIcon from '~/assets/tannen-tracker-icon.svg'

withDefaults(defineProps<{ label?: string, hideIcon?: boolean }>(), { label: 'Seite wird geladen …' })
</script>

<template>
  <div class="grid justify-items-center gap-3 text-center text-sm text-muted" role="status">
    <div v-if="!hideIcon" class="grid size-20 place-items-center rounded-full bg-success/10">
      <img :src="trackerIcon" alt="" width="48" height="48" class="loader-icon">
    </div>
    <span>{{ label }}</span>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .loader-icon {
    transform-origin: 50% 80%;
    animation: loader-jiggle 1.2s ease-in-out infinite;
  }
}

@keyframes loader-jiggle {
  0%, 50%, 100% { transform: rotate(0deg); }
  12% { transform: rotate(-9deg); }
  24% { transform: rotate(8deg); }
  35% { transform: rotate(-4deg); }
  44% { transform: rotate(2deg); }
}
</style>
