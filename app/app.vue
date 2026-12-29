<script setup lang="ts">
import trackerIcon from '~/assets/icons/tannen-tracker-icon.svg?no-inline'

const route = useRoute()
const { isLoading } = useLoadingIndicator({ hideDelay: 0 })
const { localeProperties } = useI18n()

useHead({
  htmlAttrs: { lang: () => localeProperties.value.language },
  link: [
    { rel: 'icon', type: 'image/svg+xml', href: trackerIcon },
    { rel: 'manifest', href: '/manifest.webmanifest' },
    { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
  ],
})
</script>

<template>
  <UApp>
    <main class="viewport-safe-area">
      <div :class="{ shell: route.path !== '/' }">
        <NuxtPage />
      </div>
    </main>
    <div v-if="isLoading" class="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-default">
      <PageLoader />
    </div>
  </UApp>
</template>
