<script setup lang="ts">
import type { AdminTour, Coordinates, TourAction, TourStop } from '#shared/types/tour'
import AdminTourControls from '~/components/AdminTourControls.vue'
import AdminTourList from '~/components/AdminTourList.vue'
import AppIcon from '~/components/AppIcon.vue'
import CollapsibleSection from '~/components/CollapsibleSection.vue'
import SectionTitle from '~/components/SectionTitle.vue'
import TourStatusBadge from '~/components/TourStatusBadge.vue'

const { t } = useI18n()
const { locationAge } = useTourDisplay()
definePageMeta({ key: route => route.path })
useSeoMeta({ title: () => t('tourEditor.seoTitle') })
const id = String(useRoute().params.id)
const url = `/api/admin/tours/${encodeURIComponent(id)}`
const origin = useRequestURL().origin
const toast = useToast()
const tour = shallowRef<AdminTour | null>(null)
const details = ref({ name: '', plannedDate: '', plannedTime: '', groupSize: null as number | null })
const detailsOpen = ref(false)
const stopEditorOpen = ref(false)
const guestLinkOpen = ref(false)
const deleteOpen = ref(false)
const deleteName = ref('')
const deleteNameTouched = ref(false)
const deleteError = ref('')
const recentTourWindow = 5 * 60_000
const error = ref('')
const busy = ref(false)
const loaded = ref(false)
const now = ref(Date.now())
const stale = computed(() => isLocationStale(tour.value?.location, now.value))
let clock: ReturnType<typeof setInterval> | undefined
const expiry = ref('')
const guestUrl = computed(() => tour.value?.sharePath ? new URL(tour.value.sharePath, origin).href : '')
const orderDraft = shallowRef<number[]>()
const editing = ref<number | null>(null)
const draft = ref({ label: '', latitude: '', longitude: '' })
const stopEditor = useTemplateRef<HTMLFormElement>('stopEditor')
let removalToast: ReturnType<typeof toast.add> | undefined
let leaving = false

const editable = computed(() => tour.value?.status !== 'finished')
const canDelete = computed(() => tour.value !== null && deleteName.value === tour.value.name)
const deleteNameError = computed(() => deleteNameTouched.value && deleteName.value !== '' && !canDelete.value
  ? t('tourEditor.nameMismatch')
  : undefined)
const detailsChanged = computed(() => {
  const saved = tour.value
  return saved !== null && (
    details.value.name !== saved.name
    || details.value.plannedDate !== saved.plannedDate
    || details.value.plannedTime !== (saved.plannedTime ?? '')
    || details.value.groupSize !== saved.groupSize
  )
})
const order = computed(() => orderDraft.value
  ?? tour.value?.stops.filter(stop => stop.status === 'pending' || stop.status === 'current').map(stop => stop.id)
  ?? [])
const draftCoordinates = computed<Coordinates | null>(() => {
  if (draft.value.latitude === '' || draft.value.longitude === '') return null
  const latitude = Number(draft.value.latitude)
  const longitude = Number(draft.value.longitude)
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null
})

function resetEditor(snapshot: AdminTour) {
  details.value = {
    name: snapshot.name,
    plannedDate: snapshot.plannedDate,
    plannedTime: snapshot.plannedTime ?? '',
    groupSize: snapshot.groupSize,
  }
  expiry.value = expiryInput(snapshot.shareExpiresAt) || defaultExpiryDate(snapshot.plannedDate)
}

async function refresh(force = false) {
  if (busy.value && !force) return
  const previous = tour.value
  try {
    const snapshot = await $fetch<AdminTour>(url, { retry: 0, timeout: 8000 })
    if (!force && (busy.value || previous !== tour.value)) return
    if (!previous && snapshot.createdAt != null) {
      const age = Date.now() - snapshot.createdAt
      detailsOpen.value = age >= 0 && age < recentTourWindow
    }
    // Let an editor finish a draft against their last-read revision. A stale save reloads it.
    if (force || !previous) {
      tour.value = snapshot
      resetEditor(snapshot)
    } else if (snapshot.revision === previous.revision) {
      tour.value = snapshot
    } else {
      // Start availability can change independently of this tour's draft and revision.
      tour.value = { ...previous, otherActiveTour: snapshot.otherActiveTour }
    }
    loaded.value = true
  } catch (failure) {
    if (!force && (busy.value || previous !== tour.value)) return
    const status = responseStatus(failure)
    if (status === 401) await navigateTo('/admin')
    else if (status === 404) {
      tour.value = null
      loaded.value = true
      stopPolling()
    } else if (force || !previous) error.value = t('tourEditor.loadError')
  }
}

const stopPolling = useVisiblePolling(refresh)
onMounted(() => { clock = setInterval(() => { now.value = Date.now() }, 1000) })
onBeforeUnmount(() => {
  leaving = true
  clearInterval(clock)
  dismissRemovalToast()
})

async function save<T extends AdminTour | { tour: AdminTour, sharePath: string }>(
  path: string, method: 'POST' | 'PATCH' | 'DELETE' | 'PUT', body = {}, { preserveEditor = false } = {},
) {
  if (!tour.value || busy.value) return
  const revision = tour.value.revision
  busy.value = true
  error.value = ''
  try {
    const result: AdminTour | { tour: AdminTour, sharePath: string } = await $fetch<T>(
      url + path, { method, body: { revision, ...body }, retry: 0, timeout: 10_000 },
    )
    const snapshot = 'tour' in result ? result.tour : result
    dismissRemovalToast()
    tour.value = snapshot
    if (!preserveEditor) resetEditor(snapshot)
    return result as T
  } catch (failure) {
    const status = responseStatus(failure)
    if (status === 401) await navigateTo('/admin')
    else if (status === 409) {
      await refresh(true)
      if (stopEditorOpen.value && (!editable.value || (editing.value !== null
        && !tour.value?.stops.some(stop => stop.id === editing.value && stop.status === 'pending')))) {
        stopEditorOpen.value = false
      }
      error.value = t('tourEditor.saveConflict')
    } else {
      error.value = t('tourEditor.saveError')
    }
  } finally {
    busy.value = false
  }
}

async function saveOrder(stopIds: number[]) {
  if (!tour.value || busy.value) return
  orderDraft.value = stopIds
  try {
    await save('/stop-order', 'PUT', { stopIds }, { preserveEditor: true })
  } finally {
    orderDraft.value = undefined
  }
}

function saveDetails() {
  return save('', 'PATCH', { ...details.value, plannedTime: details.value.plannedTime || null })
}

function prepareStopEditor(stop?: TourStop) {
  error.value = ''
  editing.value = stop?.id ?? null
  draft.value = stop
    ? { label: stop.label, latitude: String(stop.latitude), longitude: String(stop.longitude) }
    : { label: '', latitude: '', longitude: '' }
}

function openStopEditor(stop: TourStop) {
  prepareStopEditor(stop)
  stopEditorOpen.value = true
}

function focusStopEditor(event: Event) {
  event.preventDefault()
  stopEditor.value?.focus({ preventScroll: true })
}

function placeStop(coordinates: Coordinates) {
  if (busy.value) return
  draft.value.latitude = coordinates.latitude.toFixed(6)
  draft.value.longitude = coordinates.longitude.toFixed(6)
}

async function saveStop() {
  if (!draftCoordinates.value) return
  const data = { ...draftCoordinates.value, label: draft.value.label }
  const result = editing.value
    ? await save(`/stops/${editing.value}`, 'PATCH', data)
    : await save('/stops', 'POST', data)
  if (result) stopEditorOpen.value = false
}

async function removeStop(stop: TourStop) {
  const result = await save(`/stops/${stop.id}`, 'DELETE', {}, { preserveEditor: true })
  if (!result || leaving) return
  removalToast = toast.add({
    title: t('tourEditor.stopRemoved'),
    description: stop.label,
    duration: 10_000,
    actions: [{
      label: t('common.undo'),
      onClick: async () => {
        const restored = await save(`/stops/${stop.id}/restore`, 'POST', {}, { preserveEditor: true })
        if (leaving) return
        toast.add(restored
          ? { title: t('tourEditor.stopRestored'), color: 'success' }
          : { title: t('tourEditor.stopRestoreError'), color: 'error' })
      },
    }],
  })
}

function dismissRemovalToast() {
  if (removalToast) toast.remove(removalToast.id)
  removalToast = undefined
}

watch(deleteOpen, (open) => {
  if (open) return
  deleteName.value = ''
  deleteNameTouched.value = false
  deleteError.value = ''
})

async function deleteTour() {
  if (!tour.value || !canDelete.value || busy.value) return
  busy.value = true
  deleteError.value = ''
  try {
    await $fetch(url, {
      method: 'DELETE',
      body: { name: deleteName.value, revision: tour.value.revision },
      retry: 0,
      timeout: 10_000,
    })
    await navigateTo('/admin', { replace: true })
  } catch (failure) {
    const status = responseStatus(failure)
    if (status === 401 || status === 404) await navigateTo('/admin', { replace: true })
    else if (status === 409) {
      deleteName.value = ''
      deleteNameTouched.value = false
      await refresh(true)
      deleteError.value = t('tourEditor.deleteConflict')
    } else {
      deleteError.value = t('tourEditor.deleteError')
    }
  } finally {
    busy.value = false
  }
}

function run(action: TourAction) {
  return save('/actions', 'POST', { action, expectedCurrentStopId: tour.value?.currentStopId ?? undefined }, {
    preserveEditor: action === 'undo-start',
  })
}

async function issueLink() {
  if (!expiry.value) return
  await save('/share-link', 'POST', {
    expiryDate: expiry.value,
  })
}

async function saveLinkExpiry() {
  const savedExpiry = tour.value?.shareExpiresAt
  if (savedExpiry == null || busy.value || !expiry.value || expiry.value === expiryInput(savedExpiry)) return

  await save('/share-link', 'PATCH', { expiryDate: expiry.value }, { preserveEditor: true })
  if (tour.value?.shareExpiresAt != null) expiry.value = expiryInput(tour.value.shareExpiresAt)
}

async function revokeLink() {
  await save('/share-link', 'DELETE')
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(guestUrl.value)
    toast.add({ title: t('tourEditor.linkCopied'), color: 'success' })
  } catch {
    toast.add({
      title: t('tourEditor.linkCopyError'),
      description: t('tourEditor.linkCopyHelp'),
      color: 'error',
    })
  }
}
</script>

<template>
  <UButton to="/admin" color="neutral" variant="outline">
    <AppIcon name="arrow-left" class="size-5" />
    {{ $t('tourEditor.allTours') }}
  </UButton>
  <p v-if="error && !stopEditorOpen" class="error" role="alert">{{ error }}</p>
  <p v-if="!tour && (loaded || error)" class="muted">{{ $t('tourEditor.unavailable') }}</p>
  <PageLoader v-else-if="!tour" :label="$t('common.tourLoading')" hide-icon class="py-4" />
  <template v-else>
    <CollapsibleSection v-model="detailsOpen" heading="h1">
      <template #header>
        <SectionTitle as="span" icon="tour-details" class="flex-1">
          {{ $t('tourEditor.details') }}
          <span class="block text-sm font-normal wrap-anywhere text-muted" :class="{ invisible: detailsOpen }">{{ tour.name }}</span>
        </SectionTitle>
        <TourStatusBadge :status="tour.status" />
      </template>
      <template #body>
        <TourDetailsForm
          v-model="details" :busy="busy" :readonly="!editable" :hide-submit="!detailsChanged"
          :button="$t('tourEditor.saveDetails')" @save="saveDetails"
        />
      </template>
    </CollapsibleSection>

    <section class="panel">
      <SectionTitle icon="tour-controls">{{ $t('tourEditor.controls') }}</SectionTitle>
      <template v-if="tour.status === 'planned'">
        <i18n-t v-if="tour.otherActiveTour" keypath="tourEditor.finishOtherTour" tag="p" scope="global" class="muted wrap-anywhere">
          <template #tour>
            <NuxtLink :to="`/admin/tours/${tour.otherActiveTour.id}`" class="underline">{{ tour.otherActiveTour.name }}</NuxtLink>
          </template>
        </i18n-t>
        <p v-else-if="!tour.stops.length" class="muted">{{ $t('tourEditor.needsStation') }}</p>
        <UButton :disabled="busy || !tour.stops.length || !!tour.otherActiveTour" @click="run('start')">{{ $t('tourEditor.start') }}</UButton>
      </template>
      <template v-else-if="tour.status === 'active'">
        <AdminTourControls :tour="tour" :busy="busy" @action="run" />
        <p v-if="!tour.location" class="muted">{{ $t('tourEditor.waitingForLocation') }}</p>
        <p v-else class="muted">
          <template v-if="stale">{{ $t('location.stale') }} · </template>
          {{ $t('location.updated', { age: locationAge(tour.location.recordedAt, now) }) }}
          · {{ tour.location.latitude.toFixed(5) }}, {{ tour.location.longitude.toFixed(5) }}
        </p>
      </template>
      <p v-else>{{ $t('tourEditor.finished') }}</p>
      <p v-if="tour.status !== 'finished'" class="muted">
        <NuxtLink to="/admin#live-standort" class="underline">{{ $t('tracking.title') }}</NuxtLink>
      </p>
    </section>

    <section class="panel">
      <SectionTitle icon="route">{{ $t('stations.title') }}</SectionTitle>
      <AdminTourList
        :order="order" :stops="tour.stops" :editable="editable" :disabled="busy || stopEditorOpen" :saving-order="!!orderDraft"
        @edit="openStopEditor" @remove="removeStop" @reorder="saveOrder"
      />
      <div v-if="editable">
        <UDrawer
          v-model:open="stopEditorOpen"
          handle-only
          :dismissible="!busy"
          :content="{ onOpenAutoFocus: focusStopEditor }"
          :ui="{
            overlay: 'z-40',
            content: 'z-50 mx-auto max-h-[min(90dvh,calc(100dvh-env(safe-area-inset-top,0px)))] max-w-3xl rounded-t-2xl',
            container: 'station-editor-container min-h-0 overflow-hidden',
            body: 'min-h-0 space-y-4 overflow-y-auto overscroll-contain',
            footer: 'shrink-0',
          }"
        >
          <UButton color="neutral" variant="outline" block class="enabled:cursor-pointer" :disabled="busy" @click="prepareStopEditor()">
            <AppIcon name="plus" class="size-5" />
            {{ $t('stations.add') }}
          </UButton>
          <template #title>
            <SectionTitle id="stop-editor-title" as="span" :icon="editing !== null ? 'pencil' : 'plus'">
              {{ editing !== null ? $t('stations.edit') : $t('stations.add') }}
            </SectionTitle>
          </template>
          <template #body>
            <form id="stop-editor" ref="stopEditor" aria-labelledby="stop-editor-title" tabindex="-1" class="stack focus:outline-none" @submit.prevent="saveStop">
              <div class="fields grid-cols-2">
                <UFormField :label="$t('tourEditor.stopName')" class="col-span-2" required><UInput v-model="draft.label" class="w-full" required maxlength="120" /></UFormField>
                <UFormField :label="$t('tourEditor.latitude')" required><UInput :model-value="draft.latitude" class="w-full" type="number" step="any" min="-90" max="90" required @update:model-value="draft.latitude = String($event)" /></UFormField>
                <UFormField :label="$t('tourEditor.longitude')" required><UInput :model-value="draft.longitude" class="w-full" type="number" step="any" min="-180" max="180" required @update:model-value="draft.longitude = String($event)" /></UFormField>
              </div>
              <p class="muted">{{ $t('tourEditor.placeStopHelp') }}</p>
            </form>
            <ClientOnly fallback-tag="p" :fallback="$t('map.loading')">
              <TourMap :stops="tour.stops" :location="tour.location" :stale="stale" editable :draft="draftCoordinates" @place="placeStop" />
            </ClientOnly>
          </template>
          <template #footer>
            <p v-if="error" class="error" role="alert">{{ error }}</p>
            <div class="actions justify-end">
              <UButton :disabled="busy" color="neutral" variant="ghost" @click="stopEditorOpen = false">{{ $t('common.cancel') }}</UButton>
              <UButton type="submit" form="stop-editor" :loading="busy" :disabled="!draftCoordinates">{{ $t('tourEditor.saveStop') }}</UButton>
            </div>
          </template>
        </UDrawer>
      </div>
      <ClientOnly v-if="tour.stops.length" fallback-tag="p" :fallback="$t('map.loading')">
        <TourMap :stops="tour.stops" :location="tour.location" :stale="stale" />
      </ClientOnly>
    </section>

    <CollapsibleSection v-model="guestLinkOpen">
      <template #header>
        <SectionTitle as="span" icon="link">{{ $t('tourEditor.guestLink') }}</SectionTitle>
      </template>
      <template #body>
        <div class="space-y-4">
          <p class="muted">{{ $t('tourEditor.guestLinkHelp') }}</p>
          <UFormField v-if="guestUrl" :label="$t('tourEditor.guestLink')">
            <div class="flex items-center gap-2">
              <UInput :model-value="guestUrl" class="min-w-0 flex-1" :ui="{ base: 'min-h-11' }" readonly />
              <UTooltip :text="$t('tourEditor.copyLink')">
                <UButton class="size-11 shrink-0 justify-center" color="neutral" variant="outline" :aria-label="$t('tourEditor.copyLink')" @click="copyLink">
                  <AppIcon name="copy" class="size-5" />
                </UButton>
              </UTooltip>
            </div>
          </UFormField>
          <p v-else-if="tour.shareExpiresAt !== null" class="muted">{{ $t('tourEditor.linkHidden') }}</p>
          <UFormField
            :label="$t('tourEditor.linkExpiry')" required
            :description="tour.shareExpiresAt !== null ? $t('tourEditor.linkExpiryHelp') : undefined"
          >
            <UInput v-model="expiry" type="date" required :disabled="busy" @blur="saveLinkExpiry" @keydown.enter="saveLinkExpiry" />
          </UFormField>
          <div class="actions">
            <UButton v-if="tour.shareExpiresAt === null" :disabled="busy || !expiry" @click="issueLink">{{ $t('tourEditor.createLink') }}</UButton>
            <template v-else>
              <UPopover :content="{ align: 'start' }">
                <UButton variant="outline" :disabled="busy || !expiry">{{ $t('tourEditor.rotateLink') }}</UButton>
                <template #content="{ close }">
                  <div class="stack w-72 max-w-[calc(100vw-2rem)] p-4">
                    <h3 class="font-semibold">{{ $t('tourEditor.rotateLinkQuestion') }}</h3>
                    <p class="muted">{{ $t('tourEditor.rotateLinkHelp') }}</p>
                    <div class="actions flex-nowrap justify-end whitespace-nowrap">
                      <UButton color="neutral" variant="ghost" @click="close">{{ $t('common.cancel') }}</UButton>
                      <UButton :disabled="busy || !expiry" @click="close(); issueLink()">{{ $t('tourEditor.createLink') }}</UButton>
                    </div>
                  </div>
                </template>
              </UPopover>
              <UPopover :content="{ align: 'start' }">
                <UButton color="error" variant="outline" :disabled="busy">{{ $t('tourEditor.revokeLink') }}</UButton>
                <template #content="{ close }">
                  <div class="stack w-72 max-w-[calc(100vw-2rem)] p-4">
                    <h3 class="font-semibold">{{ $t('tourEditor.revokeLinkQuestion') }}</h3>
                    <p class="muted">{{ $t('tourEditor.revokeLinkHelp') }}</p>
                    <div class="actions justify-end">
                      <UButton color="neutral" variant="ghost" @click="close">{{ $t('common.cancel') }}</UButton>
                      <UButton color="error" :disabled="busy" @click="close(); revokeLink()">{{ $t('tourEditor.revokeLink') }}</UButton>
                    </div>
                  </div>
                </template>
              </UPopover>
            </template>
          </div>
        </div>
      </template>
    </CollapsibleSection>

    <CollapsibleSection v-model="deleteOpen">
      <template #header>
        <SectionTitle as="span" icon="trash" icon-class="text-error" class="text-highlighted">{{ $t('tourEditor.delete') }}</SectionTitle>
      </template>
      <template #body>
        <form class="stack" @submit.prevent="deleteTour">
          <p class="muted">
            {{ $t('tourEditor.deleteHelp') }}
            <template v-if="tour.status === 'active'">{{ $t('tourEditor.deleteActiveHelp') }}</template>
          </p>
          <UFormField :label="$t('tourEditor.confirmName')" :error="deleteNameError" required>
            <template #description>
              <i18n-t keypath="tourEditor.enterName" scope="global">
                <template #name><strong class="whitespace-pre-wrap wrap-anywhere">{{ tour.name }}</strong></template>
              </i18n-t>
            </template>
            <UInput
              v-model="deleteName" class="w-full sm:max-w-sm" maxlength="120" required
              autocomplete="off" autocapitalize="off" :spellcheck="false" :disabled="busy"
              @blur="deleteNameTouched = true"
            />
          </UFormField>
          <p v-if="deleteError" class="error" role="alert">{{ deleteError }}</p>
          <UButton type="submit" color="error" :disabled="!canDelete" :loading="busy">{{ $t('tourEditor.delete') }}</UButton>
        </form>
      </template>
    </CollapsibleSection>
  </template>
</template>

<style scoped>
:global(.station-editor-container) {
  padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
  padding-left: calc(1rem + env(safe-area-inset-left, 0px));
  padding-right: calc(1rem + env(safe-area-inset-right, 0px));
}
</style>
