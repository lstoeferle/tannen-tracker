<script setup lang="ts">
import type { Coordinates, GuestTourResponse } from '#shared/types/tour'
import { tourStaleAfter } from '#shared/utils/tour-time'
import BottomSheet from '~/components/BottomSheet.vue'
import GuestTourEnded from '~/components/GuestTourEnded.vue'
import GuestTourHeader from '~/components/GuestTourHeader.vue'
import GuestTourStationList from '~/components/GuestTourStationList.vue'
import GuestTourTeaser from '~/components/GuestTourTeaser.vue'

const { t } = useI18n()
definePageMeta({ key: route => route.path })
useSeoMeta({ title: () => t('guest.seoTitle'), robots: 'noindex, nofollow' })
const token = String(useRoute().params.shareToken)
const tour = shallowRef<GuestTourResponse | null>(null)
const unavailable = ref(false)
const offline = ref(false)
const showMap = ref(false)
const sheetHeight = ref<number>()
const focusPoint = shallowRef<Coordinates>()
const sidebarTitleId = useId()
const sheetTitleId = useId()
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
const controller = new AbortController()

const stopPolling = useVisiblePolling(async () => {
  try {
    tour.value = await $fetch<GuestTourResponse>(`/api/t/${encodeURIComponent(token)}`, {
      retry: 0, timeout: 8000, signal: controller.signal,
    })
    now.value = Date.now()
    offline.value = false
  } catch (error) {
    if (controller.signal.aborted) return
    if (responseStatus(error) === 404) {
      tour.value = null
      unavailable.value = true
      offline.value = false
      stopPolling()
    } else {
      offline.value = true
    }
  }
}, 10_000)
onMounted(() => { clock = setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => {
  controller.abort()
  clearInterval(clock)
})

const location = computed(() => offline.value || tour.value?.status === 'finished' ? null : tour.value?.location)
const stale = computed(() => isLocationStale(location.value, now.value))
const staleAfter = computed(() => {
  const snapshot = tour.value
  return snapshot && snapshot.status !== 'finished' ? tourStaleAfter(snapshot.plannedDate, snapshot.plannedTime) : null
})

function focusStop({ latitude, longitude }: Coordinates) {
  focusPoint.value = { latitude, longitude }
}
</script>

<template>
  <p v-if="unavailable" class="panel" role="status">{{ $t('guest.invalidLink') }}</p>
  <p v-else-if="!tour && offline" class="panel" role="status">{{ $t('guest.reconnecting') }}</p>
  <div v-else-if="!tour" class="fixed inset-0 grid place-items-center bg-linear-to-b from-success/10 to-default">
    <PageLoader :label="$t('common.tourLoading')" />
  </div>
  <GuestTourEnded
    v-else-if="tour.status === 'finished' || (staleAfter !== null && now > staleAfter)"
    :tour-name="tour.name"
    :group-size="tour.groupSize"
  />
  <GuestTourTeaser
    v-else-if="tour.status === 'planned' && !showMap"
    :tour-name="tour.name"
    :group-size="tour.groupSize"
    :planned-date="tour.plannedDate"
    :planned-time="tour.plannedTime"
    :now="now"
    :offline="offline"
    @show-map="showMap = true"
  />
  <div
    v-else
    class="fixed inset-y-0 isolate overflow-hidden bg-muted left-[env(safe-area-inset-left)] right-[env(safe-area-inset-right)]
      lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]"
  >
    <aside
      :aria-labelledby="sidebarTitleId"
      class="hidden min-h-0 flex-col border-r border-default bg-default
        pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] lg:flex"
    >
      <GuestTourHeader
        class="shrink-0 pt-5"
        :tour="tour"
        :title-id="sidebarTitleId"
        :offline="offline"
        :stale="stale"
        :now="now"
      />
      <GuestTourStationList
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        :tour="tour"
        @select="focusStop"
      />
    </aside>

    <div class="absolute inset-0 lg:relative">
      <ClientOnly>
        <TourMap
          v-if="sheetHeight !== undefined"
          :stops="tour.stops"
          :location="location"
          :stale="stale"
          :bottom-inset="sheetHeight"
          :focus-point="focusPoint"
        />
        <template #fallback>
          <p class="absolute inset-0 grid place-items-center text-muted" role="status">{{ $t('map.loading') }}</p>
        </template>
      </ClientOnly>
    </div>

    <BottomSheet
      v-slot="{ headerAttrs, contentAttrs }"
      :aria-labelledby="sheetTitleId"
      class="z-10 max-w-lg lg:hidden"
      @resize="sheetHeight = $event"
    >
      <GuestTourHeader
        v-bind="headerAttrs"
        :tour="tour"
        :title-id="sheetTitleId"
        show-handle
        :offline="offline"
        :stale="stale"
        :now="now"
      />
      <GuestTourStationList v-bind="contentAttrs" :tour="tour" @select="focusStop" />
    </BottomSheet>
  </div>
</template>
