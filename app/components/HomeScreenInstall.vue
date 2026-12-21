<script setup lang="ts">
import CollapsibleSection from '~/components/CollapsibleSection.vue'
import SectionTitle from '~/components/SectionTitle.vue'

const { $homeScreenInstall } = useNuxtApp()
const prompt = computed(() => $homeScreenInstall?.prompt.value)
const isInstalled = computed(() => $homeScreenInstall?.installed.value)
const isReady = ref(false)
const isIos = ref(false)
const isStandalone = ref(false)
const isPrompting = ref(false)
const sectionOpen = ref(true)
const showInstructions = ref(false)
const instructionsId = useId()
const sectionStorageKey = 'tannen-tracker:install-section'
const isDev = import.meta.dev
const canInstall = computed(() => Boolean(prompt.value) || isIos.value)
let standaloneMode: MediaQueryList

function updateDisplayMode() {
  isStandalone.value = standaloneMode.matches
    || ('standalone' in navigator && navigator.standalone === true)
}

async function install() {
  if (!prompt.value) {
    showInstructions.value = !showInstructions.value
    return
  }

  isPrompting.value = true
  try {
    const { outcome } = await prompt.value.prompt()
    if (outcome === 'accepted') $homeScreenInstall.installed.value = true
  } catch {
    // The browser may withdraw the prompt before it can be opened.
  } finally {
    $homeScreenInstall.prompt.value = undefined
    isPrompting.value = false
  }
}

onMounted(() => {
  try {
    sectionOpen.value = window.localStorage.getItem(sectionStorageKey) !== 'collapsed'
  } catch {
    // Keep the section expanded if storage is unavailable.
  }
  watch(sectionOpen, (open) => {
    try {
      window.localStorage.setItem(sectionStorageKey, open ? 'expanded' : 'collapsed')
    } catch {
      // The section still works without persistent storage.
    }
  })

  standaloneMode = window.matchMedia('(display-mode: standalone)')
  updateDisplayMode()
  // iPadOS can present itself as a Mac when using a desktop user agent.
  isIos.value = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

  standaloneMode.addEventListener('change', updateDisplayMode)
  isReady.value = true
})

onBeforeUnmount(() => {
  standaloneMode?.removeEventListener('change', updateDisplayMode)
})
</script>

<template>
  <CollapsibleSection v-if="isReady && !isStandalone && !isInstalled && (canInstall || isDev)" v-model="sectionOpen">
    <template #header>
      <SectionTitle as="span" icon="install">{{ $t('install.title') }}</SectionTitle>
    </template>
    <template #body>
      <p class="text-sm text-toned">
        {{ $t('install.description') }}
      </p>
      <div class="mt-4">
        <UButton
          type="button"
          color="neutral"
          variant="outline"
          size="md"
          class="w-full justify-center sm:w-auto"
          :loading="isPrompting"
          :disabled="!canInstall"
          :aria-expanded="isIos && !prompt ? showInstructions : undefined"
          :aria-controls="isIos && !prompt ? instructionsId : undefined"
          @click="install"
        >
          {{ $t('install.title') }}
        </UButton>
        <i18n-t
          v-if="isIos && !prompt" v-show="showInstructions" :id="instructionsId"
          keypath="install.safariInstructions" tag="p" scope="global" class="mt-2 max-w-md text-sm text-toned"
        >
          <template #share><strong>{{ $t('install.safariShare') }}</strong></template>
          <template #add><strong>{{ $t('install.safariAdd') }}</strong></template>
        </i18n-t>
      </div>
    </template>
  </CollapsibleSection>
</template>
