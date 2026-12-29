<script setup lang="ts">
import AppIcon from '~/components/AppIcon.vue'

withDefaults(defineProps<{
  icon: InstanceType<typeof AppIcon>['$props']['name']
  iconClass?: string
  as?: 'h2' | 'span'
}>(), { as: 'h2', iconClass: 'text-muted' })
</script>

<template>
  <component :is="as" class="flex min-w-0 items-start gap-2 text-lg font-semibold">
    <AppIcon :name="icon" class="mt-1 size-5" :class="iconClass" />
    <span class="min-w-0">
      <slot />
    </span>
  </component>
</template>
