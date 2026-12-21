<script setup lang="ts">
import sprite from '~/assets/icons/interface.svg?no-inline'

type IconName =
  | 'arrow-left' | 'arrow-right' | 'chevron-down' | 'chevron-right'
  | 'undo' | 'skip' | 'fit-route' | 'active-tour' | 'saved-tours' | 'tour-details'
  | 'tour-controls' | 'route' | 'link'
  | 'plus' | 'pencil' | 'trash' | 'install' | 'locate' | 'copy' | 'drag-handle' | 'more'

defineProps<{ name: IconName }>()
</script>

<template>
  <svg
    aria-hidden="true"
    focusable="false"
    class="shrink-0"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <use :href="`${sprite}#${name}`" />
  </svg>
</template>
