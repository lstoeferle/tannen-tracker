<script setup lang="ts">
import type { AdminTour, TourAction, TourSummary } from '#shared/types/tour'
import AdminTourControls from '~/components/AdminTourControls.vue'
import AppIcon from '~/components/AppIcon.vue'
import BottomSheet from '~/components/BottomSheet.vue'
import Brand from '~/components/Brand.vue'
import CollapsibleSection from '~/components/CollapsibleSection.vue'
import SectionTitle from '~/components/SectionTitle.vue'
import HomeScreenInstall from '~/components/HomeScreenInstall.vue'
import LiveLocationSetup from '~/components/LiveLocationSetup.vue'
import TourStatusBadge from '~/components/TourStatusBadge.vue'

const { t } = useI18n()
const { plannedStart } = useTourDisplay()
const tourRowClass = 'grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]'

useSeoMeta({ title: () => t('admin.seoTitle') })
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
const newTourExpandedOverride = ref<boolean>()
const newTourExpanded = computed({
  get: () => newTourExpandedOverride.value ?? (toursLoaded.value && tours.value.length === 0),
  set: (expanded) => { newTourExpandedOverride.value = expanded },
})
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
    if (!request.signal.aborted) listError.value = t('admin.listError')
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
      newTourExpandedOverride.value = undefined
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
      ? t('admin.actionConflict')
      : t('admin.actionError')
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
    if (!loggedIn.value) error.value = t('admin.loginSessionError')
  } catch (failure) {
    const status = responseStatus(failure)
    if (status === 429) error.value = t('admin.loginRateLimit')
    else if (status === 401) error.value = t('admin.loginInvalid')
    else error.value = t('admin.loginError')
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
    error.value = t('admin.logoutError')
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
    error.value = t('admin.createError')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div v-if="!ready || !loggedIn" class="fixed inset-0 overflow-y-auto bg-linear-to-b from-success/10 to-default">
    <div class="grid min-h-full place-items-center px-6 py-8">
      <PageLoader v-if="!ready" :label="$t('admin.loginLoading')" />
      <div v-else class="w-full max-w-sm space-y-5">
        <header class="text-center">
          <Brand :height="80" />
        </header>
        <form class="panel" @submit.prevent="login">
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <UFormField :label="$t('admin.password')" required>
            <UInput v-model="token" type="password" class="w-full" autocomplete="off" maxlength="512" required />
          </UFormField>
          <UButton type="submit" :loading="busy" block>{{ $t('admin.signIn') }}</UButton>
        </form>
      </div>
    </div>
  </div>
  <template v-else>
    <header class="actions justify-between">
      <h1 class="sr-only">{{ $t('admin.manageTours') }}</h1>
      <Brand :height="48" />
      <UButton color="neutral" variant="outline" :loading="busy" @click="logout">{{ $t('admin.signOut') }}</UButton>
    </header>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="listError" class="error" role="alert">{{ listError }}</p>
    <p v-if="actionError && !activeTour" class="error" role="alert">{{ actionError }}</p>
    <section v-if="activeTour" class="panel hidden lg:block" :aria-label="$t('admin.activeTour')">
      <SectionTitle icon="active-tour">{{ $t('admin.activeTour') }}</SectionTitle>
      <NuxtLink :to="`/admin/tours/${activeTour.id}`" class="font-semibold wrap-anywhere underline">{{ activeTour.name }}</NuxtLink>
      <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
      <AdminTourControls :tour="activeTour" :busy="busy" @action="runActiveAction" />
    </section>
    <section class="panel">
      <SectionTitle icon="saved-tours">{{ $t('admin.savedTours') }}</SectionTitle>
      <ul v-if="tours.length" class="divide-y divide-default">
        <li v-for="tour in tours" :key="tour.id" class="py-0.5">
          <NuxtLink
            :to="`/admin/tours/${tour.id}`"
            :class="tourRowClass"
            class="rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          >
            <div class="min-w-0 wrap-anywhere">
              <p class="font-semibold">{{ tour.name }}</p>
              <p class="muted">{{ plannedStart(tour.plannedDate, tour.plannedTime, 'shortDate') }}</p>
            </div>
            <TourStatusBadge :status="tour.status" class="col-start-1 row-start-2 justify-self-start sm:col-start-2 sm:row-start-1" />
            <AppIcon name="chevron-right" class="col-start-2 row-span-2 row-start-1 size-5 text-muted sm:col-start-3 sm:row-span-1" />
          </NuxtLink>
        </li>
      </ul>
      <p v-else-if="toursLoaded" class="muted">{{ $t('admin.empty') }}</p>
      <div v-else-if="!listError" role="status">
        <span class="sr-only">{{ $t('admin.loading') }}</span>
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
    <CollapsibleSection v-model="newTourExpanded">
      <template #header>
        <SectionTitle as="span" icon="plus">{{ $t('admin.newTour') }}</SectionTitle>
      </template>
      <template #body>
        <TourDetailsForm v-model="details" :busy="busy" :button="$t('admin.create')" @save="createTour" />
      </template>
    </CollapsibleSection>
    <LiveLocationSetup />
    <HomeScreenInstall />
    <div v-if="activeTour" aria-hidden="true" class="lg:hidden" :style="{ height: `${sheetHeight}px` }" />
    <BottomSheet
      v-if="activeTour"
      v-slot="{ headerAttrs, contentAttrs }"
      v-model="sheetOpen"
      :aria-labelledby="sheetTitleId"
      class="fixed! z-20 lg:hidden"
      @resize="sheetHeight = $event"
    >
      <div v-bind="headerAttrs">
        <div aria-hidden="true" class="grid h-6 place-items-center">
          <span class="h-1 w-10 rounded-full bg-inverted/30" />
        </div>
        <h2 :id="sheetTitleId">
          <button
            type="button" class="block w-full min-w-0 px-4 pb-3 text-left"
            :aria-expanded="sheetOpen" :aria-controls="contentAttrs.id"
            @click="sheetOpen = !sheetOpen"
          >
            <span class="flex items-center gap-1.5 text-xs text-success">
              <AppIcon name="active-tour" class="size-3.5 text-muted" />
              {{ $t('admin.activeTour') }}
            </span>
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
