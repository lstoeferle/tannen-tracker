<script setup lang="ts">
import trackerIcon from '~/assets/tannen-tracker-icon.svg?no-inline'

const route = useRoute()
const { isLoading } = useLoadingIndicator({ hideDelay: 0 })

useHead({
  link: [{ rel: 'icon', type: 'image/svg+xml', href: trackerIcon }],
})
</script>

<template>
  <UApp>
    <main :class="{ shell: route.path !== '/' }">
      <NuxtPage />
    </main>
    <div v-if="isLoading" class="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-default">
      <PageLoader />
    </div>
  </UApp>
</template>
