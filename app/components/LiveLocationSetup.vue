<script setup lang="ts">
import AppIcon from '~/components/AppIcon.vue'
import CollapsibleSection from '~/components/CollapsibleSection.vue'
import SectionTitle from '~/components/SectionTitle.vue'

const { t } = useI18n()
const open = ref(false)
const route = useRoute()
const toast = useToast()
const { data: setup, status, execute } = useFetch('/api/admin/tracking-setup', {
  immediate: false,
  server: false,
  retry: 0,
  timeout: 8000,
})

onMounted(() => {
  watch(() => route.hash, (hash) => {
    if (hash === '#live-standort') open.value = true
  }, { immediate: true })
})

watch(open, (expanded) => {
  if (expanded && status.value !== 'success') void execute({ dedupe: 'defer' })
})

async function copyUrl() {
  if (!setup.value?.enabled) return
  try {
    await navigator.clipboard.writeText(setup.value.url)
    toast.add({ title: t('tracking.urlCopied'), color: 'success' })
  } catch {
    toast.add({
      title: t('tracking.urlCopyError'),
      description: t('tracking.urlCopyHelp'),
      color: 'error',
    })
  }
}
</script>

<template>
  <CollapsibleSection id="live-standort" v-model="open" class="scroll-mt-4">
    <template #header>
      <SectionTitle as="span" icon="locate">{{ $t('tracking.title') }}</SectionTitle>
    </template>
    <template #body>
      <div class="space-y-3 text-sm text-toned">
        <p>{{ $t('tracking.intro') }}</p>
        <p v-if="status === 'idle' || status === 'pending'" role="status">{{ $t('tracking.loading') }}</p>
        <div v-else-if="status === 'error'" class="space-y-2">
          <p role="alert">{{ $t('tracking.loadError') }}</p>
          <UButton color="neutral" variant="outline" @click="execute()">{{ $t('common.tryAgain') }}</UButton>
        </div>
        <i18n-t v-else-if="setup && !setup.enabled" keypath="tracking.disabled" tag="p" scope="global">
          <template #username><code>NUXT_TRACKING_USERNAME</code></template>
          <template #token><code>NUXT_TRACKING_TOKEN</code></template>
        </i18n-t>
        <template v-else-if="setup?.enabled">
          <p v-if="!setup.url.startsWith('https://')">
            {{ $t('tracking.localOnly') }}
          </p>
          <ol class="list-decimal space-y-3 ps-5">
            <i18n-t keypath="tracking.installOwnTracks" tag="li" scope="global">
              <template #ownTracks><a href="https://owntracks.org/booklet/guide/apps/" class="underline">OwnTracks</a></template>
              <template #http><strong>HTTP</strong></template>
            </i18n-t>
            <li>
              {{ $t('tracking.endpointHelp') }}
              <UFormField :label="$t('tracking.urlLabel')" :ui="{ label: 'sr-only' }" class="mt-2">
                <div class="flex items-center gap-2">
                  <UInput :model-value="setup.url" readonly class="min-w-0 flex-1" />
                  <UButton color="neutral" variant="outline" class="min-h-11 shrink-0" :aria-label="$t('tracking.copyUrl')" @click="copyUrl">
                    <AppIcon name="copy" class="size-5" />
                  </UButton>
                </div>
              </UFormField>
            </li>
            <i18n-t keypath="tracking.credentials" tag="li" scope="global">
              <template #identification><strong>{{ $t('tracking.identification') }}</strong></template>
              <template #username><code class="wrap-anywhere">{{ setup.username }}</code></template>
              <template #token><code>NUXT_TRACKING_TOKEN</code></template>
            </i18n-t>
            <i18n-t keypath="tracking.background" tag="li" scope="global">
              <template #move><strong>Move</strong></template>
            </i18n-t>
            <i18n-t keypath="tracking.testFix" tag="li" scope="global">
              <template #controls><strong>{{ $t('tourEditor.controls') }}</strong></template>
            </i18n-t>
          </ol>
          <i18n-t keypath="tracking.afterTour" tag="p" scope="global">
            <template #quiet><strong>Quiet</strong></template>
          </i18n-t>
        </template>
      </div>
    </template>
  </CollapsibleSection>
</template>
