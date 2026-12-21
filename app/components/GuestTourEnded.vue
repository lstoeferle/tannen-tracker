<script setup lang="ts">
import GuestTourScreen from '~/components/GuestTourScreen.vue'

defineProps<{ tourName: string, groupSize: number | null }>()
</script>

<template>
  <GuestTourScreen :tour-name="tourName" :group-size="groupSize" message="Die Tour ist beendet." />
</template>
