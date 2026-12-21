export function useVisiblePolling(refresh: () => void | Promise<void>, intervalMs = 5000) {
  let interval: ReturnType<typeof setInterval> | undefined
  let pending = false
  let stopped = false

  async function tick() {
    if (pending || stopped || document.visibilityState !== 'visible') return
    pending = true
    try {
      await refresh()
    } finally {
      pending = false
    }
  }

  function stop() {
    stopped = true
    if (interval !== undefined) clearInterval(interval)
    if (import.meta.client) document.removeEventListener('visibilitychange', tick)
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', tick)
    interval = setInterval(tick, intervalMs)
    void tick()
  })

  onBeforeUnmount(stop)
  return stop
}
