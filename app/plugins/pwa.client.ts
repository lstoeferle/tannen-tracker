interface InstallPromptEvent extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default defineNuxtPlugin(() => {
  const prompt = shallowRef<InstallPromptEvent>()
  const installed = ref(false)

  // The browser can offer installation before the leader opens the admin page.
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    if (!installed.value) prompt.value = event as InstallPromptEvent
  })

  window.addEventListener('appinstalled', () => {
    installed.value = true
    prompt.value = undefined
  })

  onNuxtReady(() => {
    if (import.meta.dev || !('serviceWorker' in navigator)) return

    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The app and browser's HTTP cache still work if registration fails.
      console.warn('Tannen-Tracker service worker could not be registered.')
    })
  })

  return { provide: { homeScreenInstall: { prompt, installed } } }
})
