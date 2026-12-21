<script setup lang="ts">
import type { StopStatus } from '#shared/types/tour'

defineProps<{ status: StopStatus }>()
</script>

<template>
  <UBadge v-if="status !== 'pending'" :color="status === 'current' ? 'success' : 'neutral'" variant="subtle" size="sm">
    {{ $t(`stopStatus.${status}`) }}
  </UBadge>
</template>
