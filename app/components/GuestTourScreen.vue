<script setup lang="ts">
import Brand from '~/components/Brand.vue'

defineProps<{
  tourName: string
  groupSize: number | null
  message: string
}>()

const titleId = useId()
const { groupSizeLabel } = useTourDisplay()
</script>

<template>
  <section
    :aria-labelledby="titleId"
    class="viewport-safe-area fixed inset-0 overflow-y-auto bg-linear-to-b from-success/10 to-default"
  >
    <div class="grid min-h-full place-items-center px-6 py-12 text-center">
      <div class="w-full max-w-lg space-y-5">
        <Brand :height="80" />
        <div class="space-y-2">
          <h1 :id="titleId" class="text-2xl leading-tight wrap-break-word sm:text-3xl">{{ tourName }}</h1>
          <p v-if="groupSize != null" class="text-sm text-muted">{{ groupSizeLabel(groupSize) }}</p>
          <p class="text-lg" role="status">{{ message }}</p>
        </div>
        <slot />
      </div>
    </div>
  </section>
</template>
