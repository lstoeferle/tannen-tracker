<script setup lang="ts">
import type { TourStatus } from '#shared/types/tour'

defineProps<{ status: TourStatus }>()
</script>

<template>
  <UBadge class="shrink-0" :color="status === 'active' ? 'success' : 'neutral'" variant="subtle">
    {{ $t(`tourStatus.${status}`) }}
  </UBadge>
</template>
