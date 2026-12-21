<script setup lang="ts">
import AppIcon from '~/components/AppIcon.vue'

withDefaults(defineProps<{ heading?: 'h1' | 'h2' }>(), { heading: 'h2' })

const open = defineModel<boolean>({ required: true })
const bodyId = useId()
</script>

<template>
  <section class="panel space-y-0">
    <component :is="heading" class="text-lg font-semibold">
      <button
        type="button"
        class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm text-left select-none"
        :aria-expanded="open"
        :aria-controls="bodyId"
        @click="open = !open"
      >
        <span class="flex min-w-0 flex-1 items-center gap-2">
          <slot name="header" />
        </span>
        <AppIcon
          name="chevron-down"
          class="size-5 text-muted motion-safe:transition-transform motion-safe:duration-200"
          :class="{ 'rotate-180': open }"
        />
      </button>
    </component>
    <div
      :id="bodyId"
      :inert="!open"
      class="grid motion-safe:transition-[grid-template-rows] motion-safe:duration-200 motion-safe:ease-in-out"
      :class="open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'"
    >
      <div class="min-h-0 overflow-hidden">
        <div class="pt-4">
          <slot name="body" />
        </div>
      </div>
    </div>
  </section>
</template>
