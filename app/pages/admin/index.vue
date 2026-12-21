<script setup lang="ts">
import type { AdminTour, TourAction, TourSummary } from '#shared/types/tour'
import AdminTourControls from '~/components/AdminTourControls.vue'
import BottomSheet from '~/components/BottomSheet.vue'
import Brand from '~/components/Brand.vue'
import TourStatusBadge from '~/components/TourStatusBadge.vue'

const tourRowClass = 'grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-2 py-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]'

useSeoMeta({ title: 'Tourleitung' })
const { loggedIn, fetch: fetchSession, ready } = useUserSession()
const tours = ref<TourSummary[]>([])
const toursLoaded = ref(false)
const activeTour = shallowRef<AdminTour | null>(null)
const token = ref('')
const error = ref('')
const listError = ref('')
const actionError = ref('')
const busy = ref(false)
const details = ref({ name: '', plannedDate: '', plannedTime: '', groupSize: null as number | null })
const sheetOpen = ref(true)
const sheetHeight = ref(0)
const sheetTitleId = useId()
let toursRequest: AbortController | undefined

async function loadTours() {
  if (!loggedIn.value || busy.value || toursRequest) return
  const request = new AbortController()
  toursRequest = request
  try {
    const options = { signal: request.signal, retry: 0, timeout: 8000 } as const
    const summaries = await $fetch<TourSummary[]>('/api/admin/tours', options)
    if (request.signal.aborted) return
    const active = summaries.find(tour => tour.status === 'active')
    if (activeTour.value?.id !== active?.id) activeTour.value = null
    tours.value = summaries
    toursLoaded.value = true
    const snapshot = active ? await $fetch<AdminTour>(`/api/admin/tours/${active.id}`, options) : null
    if (request.signal.aborted) return
    activeTour.value = snapshot?.status === 'active' ? snapshot : null
    listError.value = ''
  } catch {
    if (!request.signal.aborted) listError.value = 'Die Touren konnten nicht vollständig geladen werden.'
  } finally {
    if (toursRequest === request) toursRequest = undefined
  }
}

function cancelTourRequest() {
  toursRequest?.abort()
  toursRequest = undefined
}

onMounted(() => {
  watch([loggedIn, busy], ([isLoggedIn, isBusy]) => {
    if (!isLoggedIn) {
      cancelTourRequest()
      tours.value = []
      toursLoaded.value = false
      activeTour.value = null
      listError.value = ''
      actionError.value = ''
    } else if (!isBusy) void loadTours()
  }, { immediate: true })
})
useVisiblePolling(loadTours)
onBeforeUnmount(cancelTourRequest)

watch(() => activeTour.value?.id, () => {
  sheetOpen.value = true
})

async function runActiveAction(action: Exclude<TourAction, 'start'>) {
  const tour = activeTour.value
  if (!tour || busy.value) return
  cancelTourRequest()
  busy.value = true
  actionError.value = ''
  try {
    const snapshot = await $fetch<AdminTour>(`/api/admin/tours/${tour.id}/actions`, {
      method: 'POST',
      body: { action, revision: tour.revision, expectedCurrentStopId: tour.currentStopId ?? undefined },
      retry: 0,
      timeout: 8000,
    })
    tours.value = tours.value.map(tour => tour.id === snapshot.id ? snapshot : tour)
    activeTour.value = snapshot.status === 'active' ? snapshot : null
  } catch (failure) {
    actionError.value = responseStatus(failure) === 409
      ? 'Die Tour wurde geändert. Prüfe den aktuellen Stand.'
      : 'Die Aktion konnte nicht gespeichert werden.'
  } finally {
    busy.value = false
  }
}

async function login() {
  busy.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: { token: token.value } })
    await fetchSession()
    if (!loggedIn.value) error.value = 'Die Anmeldung konnte nicht gespeichert werden.'
  } catch (failure) {
    const status = responseStatus(failure)
    if (status === 429) error.value = 'Zu viele Anmeldeversuche. Bitte versuche es später erneut.'
    else if (status === 401) error.value = 'Der Admin-Token ist ungültig.'
    else error.value = 'Die Anmeldung ist fehlgeschlagen.'
  } finally {
    busy.value = false
    token.value = ''
  }
}

async function logout() {
  busy.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/logout', { method: 'POST' })
    await fetchSession()
  } catch {
    error.value = 'Die Abmeldung ist fehlgeschlagen.'
  } finally {
    busy.value = false
  }
}

async function createTour() {
  busy.value = true
  error.value = ''
  try {
    const tour = await $fetch<AdminTour>('/api/admin/tours', {
      method: 'POST',
      body: { ...details.value, plannedTime: details.value.plannedTime || null },
    })
    await navigateTo(`/admin/tours/${tour.id}`)
  } catch {
    error.value = 'Die Tour konnte nicht angelegt werden. Prüfe die Eingaben und versuche es erneut.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="!ready || !loggedIn" class="fixed inset-0 overflow-y-auto bg-linear-to-b from-success/10 to-default">
    <div class="grid min-h-full place-items-center px-6 py-8">
      <PageLoader v-if="!ready" label="Anmeldung wird geprüft …" />
      <div v-else class="w-full max-w-sm space-y-5">
        <header class="text-center">
          <Brand :height="80" />
        </header>
        <form class="panel" @submit.prevent="login">
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <UFormField label="Admin-Passwort" required>
            <UInput v-model="token" type="password" class="w-full" autocomplete="off" maxlength="512" required />
          </UFormField>
          <UButton type="submit" :loading="busy" block>Anmelden</UButton>
        </form>
      </div>
    </div>
  </div>
  <template v-else>
    <header class="actions justify-between">
      <h1 class="sr-only">Touren verwalten</h1>
      <Brand :height="48" />
      <UButton color="neutral" variant="outline" :loading="busy" @click="logout">Abmelden</UButton>
    </header>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="listError" class="error" role="alert">{{ listError }}</p>
    <p v-if="actionError && !activeTour" class="error" role="alert">{{ actionError }}</p>
    <section v-if="activeTour" class="panel hidden lg:block" aria-label="Aktive Tour">
      <h2>Aktive Tour</h2>
      <NuxtLink :to="`/admin/tours/${activeTour.id}`" class="font-semibold wrap-anywhere underline">{{ activeTour.name }}</NuxtLink>
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
      <AdminTourControls :tour="activeTour" :busy="busy" @action="runActiveAction" />
    </section>
    <section class="panel">
      <h2>Gespeicherte Touren</h2>
      <ul v-if="tours.length" class="divide-y divide-default">
        <li v-for="tour in tours" :key="tour.id" class="py-0.5">
          <NuxtLink
            :to="`/admin/tours/${tour.id}`"
            :class="tourRowClass"
            class="rounded-xl hover:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          >
            <div class="min-w-0 wrap-anywhere">
              <p class="font-semibold">{{ tour.name }}</p>
              <p class="muted">{{ plannedStart(tour.plannedDate, tour.plannedTime, 'short') }}</p>
            </div>
            <TourStatusBadge :status="tour.status" class="col-start-1 row-start-2 justify-self-start sm:col-start-2 sm:row-start-1" />
            <svg aria-hidden="true" class="col-start-2 row-span-2 row-start-1 size-5 text-muted sm:col-start-3 sm:row-span-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </NuxtLink>
        </li>
      </ul>
      <p v-else-if="toursLoaded" class="muted">Keine Touren vorhanden.</p>
      <div v-else-if="!listError" role="status">
        <span class="sr-only">Touren werden geladen …</span>
        <ul aria-hidden="true" class="divide-y divide-default">
          <li v-for="row in 3" :key="row" class="py-0.5">
            <div :class="tourRowClass">
              <div class="min-w-0">
                <div class="grid h-lh items-center">
                  <USkeleton class="h-4 w-36 max-w-full motion-reduce:animate-none" />
                </div>
                <div class="muted grid h-lh items-center">
                  <USkeleton class="h-3 w-24 max-w-full motion-reduce:animate-none" />
                </div>
              </div>
              <USkeleton class="col-start-1 row-start-2 h-6 w-16 justify-self-start motion-reduce:animate-none sm:col-start-2 sm:row-start-1" />
              <USkeleton class="col-start-2 row-span-2 row-start-1 size-5 motion-reduce:animate-none sm:col-start-3 sm:row-span-1" />
            </div>
          </li>
        </ul>
      </div>
    </section>
    <section class="panel">
      <h2>Neue Tour</h2>
      <TourDetailsForm v-model="details" :busy="busy" button="Tour anlegen" @save="createTour" />
    </section>
    <div v-if="activeTour" aria-hidden="true" class="lg:hidden" :style="{ height: `${sheetHeight}px` }" />
    <BottomSheet
      v-if="activeTour"
      v-slot="{ headerAttrs, contentAttrs }"
      v-model="sheetOpen"
      :aria-labelledby="sheetTitleId"
      class="fixed! z-20 lg:hidden"
      @resize="sheetHeight = $event"
    >
      <div class="shrink-0">
        <div v-bind="headerAttrs" aria-hidden="true" class="grid h-6 place-items-center">
          <span class="h-1 w-10 rounded-full bg-inverted/30" />
        </div>
        <h2 :id="sheetTitleId">
          <button
            type="button" class="block w-full min-w-0 px-4 pb-3 text-left"
            :aria-expanded="sheetOpen" :aria-controls="contentAttrs.id"
            @click="sheetOpen = !sheetOpen"
          >
            <span class="block text-xs text-muted">Aktive Tour</span>
            <span class="block truncate text-base">{{ activeTour.name }}</span>
          </button>
        </h2>
      </div>
      <div v-bind="contentAttrs">
        <div class="space-y-2 border-t border-default p-3">
          <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
          <AdminTourControls :tour="activeTour" :busy="busy" @action="runActiveAction" />
        </div>
      </div>
    </BottomSheet>
  </template>
</template>
