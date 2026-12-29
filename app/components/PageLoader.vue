<script setup lang="ts">
import trackerIcon from '~/assets/icons/tannen-tracker-icon.svg'

defineProps<{ label?: string, hideIcon?: boolean }>()
</script>

<template>
  <div class="grid justify-items-center gap-3 text-center text-sm text-muted" role="status">
    <div v-if="!hideIcon" class="grid size-20 place-items-center rounded-full bg-success/10">
      <img :src="trackerIcon" alt="" width="48" height="48" class="loader-icon">
    </div>
    <span>{{ label ?? $t('common.pageLoading') }}</span>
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
