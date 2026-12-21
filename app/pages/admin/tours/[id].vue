<script setup lang="ts">
import type { AdminTour, Coordinates, TourAction, TourStop } from '#shared/types/tour'
import AdminTourControls from '~/components/AdminTourControls.vue'
import AdminTourList from '~/components/AdminTourList.vue'
import TourStatusBadge from '~/components/TourStatusBadge.vue'

definePageMeta({ key: route => route.path })
useSeoMeta({ title: 'Tour bearbeiten' })
const id = String(useRoute().params.id)
const url = `/api/admin/tours/${encodeURIComponent(id)}`
const origin = useRequestURL().origin
const toast = useToast()
const tour = shallowRef<AdminTour | null>(null)
const details = ref({ name: '', plannedDate: '', plannedTime: '', groupSize: null as number | null })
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
    if (responseStatus(failure) === 401) await navigateTo('/admin')
    else if (force || !previous) error.value = 'Die Tour konnte nicht geladen werden.'
  }
}

useVisiblePolling(refresh)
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
      if (editing.value && !tour.value?.stops.some(stop => stop.id === editing.value && stop.status === 'pending')) {
        editStop()
      }
      error.value = 'Die Aktion ist in diesem Zustand nicht möglich. Der gespeicherte Stand wurde neu geladen.'
    } else {
      error.value = 'Änderung konnte nicht gespeichert werden. Prüfe die Eingaben und versuche es erneut.'
    }
  } finally {
    busy.value = false
  }
}

async function saveOrder(stopIds: number[]) {
  if (!tour.value || busy.value) return
  orderDraft.value = stopIds
  try {
    const snapshot = await save<AdminTour>('/stop-order', 'PUT', { stopIds }, { preserveEditor: true })
    if (editing.value !== null && snapshot?.currentStopId === editing.value) editStop()
  } finally {
    orderDraft.value = undefined
  }
}

function saveDetails() {
  return save('', 'PATCH', { ...details.value, plannedTime: details.value.plannedTime || null })
}

function editStop(stop?: TourStop) {
  editing.value = stop?.id ?? null
  draft.value = stop
    ? { label: stop.label, latitude: String(stop.latitude), longitude: String(stop.longitude) }
    : { label: '', latitude: '', longitude: '' }
}

async function openStopEditor(stop: TourStop) {
  editStop(stop)
  await nextTick()
  stopEditor.value?.focus({ preventScroll: true })
  stopEditor.value?.scrollIntoView({ block: 'start' })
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
  if (result) editStop()
}

async function removeStop(stop: TourStop) {
  const result = await save(`/stops/${stop.id}`, 'DELETE', {}, { preserveEditor: true })
  if (!result || leaving) return
  if (editing.value === stop.id) editStop()
  removalToast = toast.add({
    title: 'Station entfernt',
    description: stop.label,
    duration: 10_000,
    actions: [{
      label: 'Rückgängig',
      onClick: async () => {
        const restored = await save(`/stops/${stop.id}/restore`, 'POST', {}, { preserveEditor: true })
        if (leaving) return
        toast.add(restored
          ? { title: 'Station wiederhergestellt', color: 'success' }
          : { title: 'Station konnte nicht wiederhergestellt werden', color: 'error' })
      },
    }],
  })
}

function dismissRemovalToast() {
  if (removalToast) toast.remove(removalToast.id)
  removalToast = undefined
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
    toast.add({ title: 'Gast-Link kopiert', color: 'success' })
  } catch {
    toast.add({
      title: 'Gast-Link konnte nicht kopiert werden',
      description: 'Markiere und kopiere den Link aus dem Feld.',
      color: 'error',
    })
  }
}
</script>

<template>
  <UButton to="/admin" color="neutral" variant="outline">
    <svg aria-hidden="true" class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M19 12H5m7 7-7-7 7-7" />
    </svg>
    Alle Touren
  </UButton>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
  <p v-if="!tour && (loaded || error)" class="muted">Keine Tour verfügbar.</p>
  <PageLoader v-else-if="!tour" label="Tour wird geladen …" hide-icon class="py-4" />
  <template v-else>
    <header class="panel">
      <div class="actions justify-between">
        <h1>Tourdetails</h1>
        <TourStatusBadge :status="tour.status" />
      </div>
      <TourDetailsForm
        v-model="details" :busy="busy" :readonly="!editable" :hide-submit="!detailsChanged"
        button="Tourdetails speichern" @save="saveDetails"
      />
    </header>

    <section class="panel">
      <h2>Tour steuern</h2>
      <template v-if="tour.status === 'planned'">
        <p v-if="tour.otherActiveTour" class="muted wrap-anywhere">
          Beende zuerst die aktive Tour:
          <NuxtLink :to="`/admin/tours/${tour.otherActiveTour.id}`" class="underline">{{ tour.otherActiveTour.name }}</NuxtLink>.
        </p>
        <p v-else-if="!tour.stops.length" class="muted">Füge mindestens eine Station hinzu, um die Tour zu starten.</p>
        <UButton :disabled="busy || !tour.stops.length || !!tour.otherActiveTour" @click="run('start')">Tour starten</UButton>
      </template>
      <template v-else-if="tour.status === 'active'">
        <AdminTourControls :tour="tour" :busy="busy" @action="run" />
        <p v-if="!tour.location" class="muted">Warte auf Standort.</p>
        <p v-else class="muted">
          {{ stale ? 'Standort nicht aktuell · ' : '' }}
          Vor {{ locationAge(tour.location.recordedAt, now) }} aktualisiert
          · {{ tour.location.latitude.toFixed(5) }}, {{ tour.location.longitude.toFixed(5) }}
        </p>
      </template>
      <p v-else>Tour abgeschlossen</p>
      <AdminTourList
        :order="order" :stops="tour.stops" :editable="editable" :busy="busy" :saving-order="!!orderDraft"
        @edit="openStopEditor" @remove="removeStop" @reorder="saveOrder"
      />
    </section>

    <section class="panel">
      <form v-if="editable" id="stop-editor" ref="stopEditor" aria-labelledby="stop-editor-title" tabindex="-1" class="stack scroll-mt-4" @submit.prevent="saveStop">
        <h2 id="stop-editor-title">{{ editing ? 'Station bearbeiten' : 'Station hinzufügen' }}</h2>
        <p class="muted">Tippe auf die Karte oder gib Koordinaten ein. Die Entwurfsmarkierung lässt sich verschieben.</p>
        <div class="fields">
          <UFormField label="Stationsname" class="sm:col-span-2" required><UInput v-model="draft.label" class="w-full" required maxlength="120" /></UFormField>
          <UFormField label="Breitengrad" required><UInput :model-value="draft.latitude" class="w-full" type="number" step="any" min="-90" max="90" required @update:model-value="draft.latitude = String($event)" /></UFormField>
          <UFormField label="Längengrad" required><UInput :model-value="draft.longitude" class="w-full" type="number" step="any" min="-180" max="180" required @update:model-value="draft.longitude = String($event)" /></UFormField>
        </div>
      </form>
      <h2 v-else>Karte</h2>
      <ClientOnly fallback-tag="p" fallback="Karte wird geladen …">
        <TourMap
          :stops="tour.stops" :location="tour.location"
          :stale="stale"
          :editable="editable" :draft="draftCoordinates" @place="placeStop"
        />
      </ClientOnly>
      <div v-if="editable" class="actions">
        <UButton type="submit" form="stop-editor" :disabled="busy || !draftCoordinates">Station speichern</UButton>
        <UButton v-if="editing" :disabled="busy" color="neutral" variant="ghost" @click="editStop()">Abbrechen</UButton>
      </div>
    </section>

    <section class="panel">
      <h2>Gast-Link</h2>
      <p class="muted">Teile den Link nur mit den vorgesehenen Gästen. Verwende bei Bedarf neutrale Stationsnamen.</p>
      <UFormField v-if="guestUrl" label="Gast-Link">
        <div class="flex items-center gap-2">
          <UInput :model-value="guestUrl" class="min-w-0 flex-1" :ui="{ base: 'min-h-11' }" readonly />
          <UTooltip text="Link kopieren">
            <UButton class="size-11 shrink-0 justify-center" color="neutral" variant="outline" aria-label="Link kopieren" @click="copyLink">
              <svg aria-hidden="true" class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="8" y="8" width="12" height="12" rx="2" />
                <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
              </svg>
            </UButton>
          </UTooltip>
        </div>
      </UFormField>
      <p v-else-if="tour.shareExpiresAt !== null" class="muted">Der bestehende Link kann hier nicht angezeigt werden. Erstelle bei Bedarf einen neuen Link.</p>
      <UFormField
        label="Gültig bis einschließlich" required
        :description="tour.shareExpiresAt !== null ? 'Änderungen werden beim Verlassen des Felds gespeichert.' : undefined"
      >
        <UInput v-model="expiry" type="date" required :disabled="busy" @blur="saveLinkExpiry" @keydown.enter="saveLinkExpiry" />
      </UFormField>
      <div class="actions">
        <UButton v-if="tour.shareExpiresAt === null" :disabled="busy || !expiry" @click="issueLink">Link erstellen</UButton>
        <template v-else>
          <UPopover :content="{ align: 'start' }">
            <UButton variant="outline" :disabled="busy || !expiry">Neuen Link erstellen</UButton>
            <template #content="{ close }">
              <div class="stack w-72 max-w-[calc(100vw-2rem)] p-4">
                <h3 class="font-semibold">Neuen Link erstellen?</h3>
                <p class="muted">Der bisherige Gast-Link wird ungültig. Teile den neuen Link mit deinen Gästen.</p>
                <div class="actions flex-nowrap justify-end whitespace-nowrap">
                  <UButton color="neutral" variant="ghost" @click="close">Abbrechen</UButton>
                  <UButton :disabled="busy || !expiry" @click="close(); issueLink()">Link erstellen</UButton>
                </div>
              </div>
            </template>
          </UPopover>
          <UPopover :content="{ align: 'start' }">
            <UButton color="error" variant="outline" :disabled="busy">Link widerrufen</UButton>
            <template #content="{ close }">
              <div class="stack w-72 max-w-[calc(100vw-2rem)] p-4">
                <h3 class="font-semibold">Link widerrufen?</h3>
                <p class="muted">Der Gast-Link wird ungültig. Gäste können die Tour darüber nicht mehr öffnen.</p>
                <div class="actions justify-end">
                  <UButton color="neutral" variant="ghost" @click="close">Abbrechen</UButton>
                  <UButton color="error" :disabled="busy" @click="close(); revokeLink()">Link widerrufen</UButton>
                </div>
              </div>
            </template>
          </UPopover>
        </template>
      </div>
    </section>
  </template>
</template>
