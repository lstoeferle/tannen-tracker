<script setup lang="ts">
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Coordinates, LocationFix, StopStatus, TourStop } from '#shared/types/tour'

const props = defineProps<{
  stops: TourStop[]
  location?: LocationFix | null
  stale?: boolean
  editable?: boolean
  draft?: Coordinates | null
  bottomInset?: number
  focusPoint?: Coordinates
}>()
const fullscreen = computed(() => props.bottomInset !== undefined)
const emit = defineEmits<{ place: [coordinates: Coordinates] }>()
const container = useTemplateRef('container')
const failed = ref(false)
const tileError = ref(false)
const hasLiveLocation = computed(() => Boolean(props.location && !props.stale))
const stationMatchRadiusMeters = 20
const stationWithGroup = computed(() => {
  if (!props.location || props.stale) return undefined
  const current = props.stops.find(stop => stop.status === 'current')
  if (current && L.latLng(point(current)).distanceTo(point(props.location)) <= stationMatchRadiusMeters) return current
  return undefined
})
const liveLocationColor = '#db2777'
const fixTimestampFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium', timeStyle: 'medium',
})
let map: L.Map | undefined
let stopsLayer: L.LayerGroup
let locationLayer: L.LayerGroup
let draftLayer: L.LayerGroup
let currentStopMarker: L.Marker | undefined
let liveMarker: L.CircleMarker | undefined
let livePing: L.CircleMarker | undefined
let fitted = false

function point(coordinates: Coordinates): L.LatLngTuple {
  return [coordinates.latitude, coordinates.longitude]
}

function place(position: L.LatLng) {
  emit('place', { latitude: position.lat, longitude: position.wrap().lng })
}

function fitPoints(points: L.LatLngTuple[], options: L.FitBoundsOptions) {
  if (!map || !points.length) return
  const bottomInset = props.bottomInset
  const padding: L.FitBoundsOptions = bottomInset === undefined
    ? { padding: [28, 28] }
    : {
        paddingTopLeft: [28, 54],
        paddingBottomRight: [28, bottomInset + 16],
      }
  map.fitBounds(L.latLngBounds(points), { ...padding, ...options })
  fitted = true
}

function fitRoute() {
  const points = props.stops.map(point)
  if (props.location) points.push(point(props.location))
  fitPoints(points, { maxZoom: 16 })
}

function centerLiveLocation() {
  if (!map || !props.location || !hasLiveLocation.value) return
  fitPoints([point(stationWithGroup.value ?? props.location)], { maxZoom: map.getZoom(), animate: false })
}

function zoomToPoint(coordinates?: Coordinates) {
  if (coordinates) fitPoints([point(coordinates)], { maxZoom: 18, animate: false })
}

function treePin(label: string, status: StopStatus | 'draft') {
  const fontSize = Math.min(30, 96 / label.length)
  return L.divIcon({
    className: `stop-pin stop-pin--${status}`,
    html: `<svg aria-hidden="true" viewBox="19 19 90 90">
      <path d="M27 27 Q64 18 101 27 Q107 29 103 34 L87 53 H94 Q100 53 96 59
        L80 76 H84 Q90 76 86 82 L68 106 Q64 111 60 106 L42 82
        Q38 76 44 76 H48 L32 59 Q28 53 34 53 H41 L25 34 Q21 29 27 27 Z" />
      <text x="64" y="46" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central">${label}</text>
    </svg>`,
    iconSize: [38, 38],
    iconAnchor: [19, 38],
    tooltipAnchor: [0, -25],
  })
}

function stopTooltip(name: string, location?: LocationFix) {
  const content = document.createElement('div')
  content.textContent = name
  if (location) content.append(locationTooltip(location))
  return content
}

function drawStops() {
  stopsLayer.clearLayers()
  currentStopMarker = undefined
  for (const [index, stop] of props.stops.entries()) {
    const marker = L.marker(point(stop), {
      icon: treePin(String(index + 1), stop.status),
      title: stop.label,
      opacity: ['visited', 'skipped'].includes(stop.status) ? 0.6 : 1,
    }).bindTooltip(stopTooltip(stop.label)).addTo(stopsLayer)
    if (stop.status === 'current') currentStopMarker = marker
  }
  if (!fitted) fitRoute()
}

function locationTooltip(location: LocationFix, stale = false) {
  const title = document.createElement('strong')
  title.textContent = stale ? 'Letzter bekannter Standort' : 'Gruppe'
  const timestamp = document.createElement('time')
  timestamp.className = 'text-[0.875em]'
  timestamp.dateTime = new Date(location.recordedAt).toISOString()
  timestamp.textContent = fixTimestampFormat.format(location.recordedAt)
  const content = document.createElement('div')
  content.append(title, document.createElement('br'), timestamp)
  return content
}

function drawLocation() {
  const { location, stale } = props
  const groupedLocation = stationWithGroup.value ? location ?? undefined : undefined
  if (currentStopMarker) {
    const classes = currentStopMarker.getElement()?.classList
    const wasGrouped = classes?.contains('stop-pin--with-group')
    classes?.toggle('stop-pin--with-group', !!groupedLocation)
    if (groupedLocation || wasGrouped) {
      currentStopMarker.setTooltipContent(stopTooltip(currentStopMarker.options.title ?? '', groupedLocation))
    }
  }
  if (!location || groupedLocation) {
    locationLayer.clearLayers()
    liveMarker = livePing = undefined
    return
  }
  const position = point(location)
  if (stale && livePing) {
    locationLayer.removeLayer(livePing)
    livePing = undefined
  } else if (!stale && !livePing) {
    livePing = L.circleMarker(position, {
      pane: 'liveLocation', className: 'live-location-ping',
      radius: 12, color: liveLocationColor, weight: 2, opacity: 0.65,
      fill: false, interactive: false,
    }).addTo(locationLayer)
    liveMarker?.bringToFront()
  } else {
    livePing?.setLatLng(position)
  }
  if (!liveMarker) {
    liveMarker = L.circleMarker(position, {
      pane: 'liveLocation', bubblingMouseEvents: false,
      radius: 10, color: '#fff', weight: 3, fillOpacity: 1,
    }).bindTooltip('', { offset: [10, 0] }).addTo(locationLayer)
    liveMarker.getElement()?.setAttribute('tabindex', '0')
  }
  liveMarker.setLatLng(position)
    .setStyle({ fillColor: stale ? '#6b7280' : liveLocationColor })
    .setTooltipContent(locationTooltip(location, stale))
  if (!fitted) fitRoute()
}

function drawDraft() {
  draftLayer.clearLayers()
  if (!props.draft || !props.editable) return
  L.marker(point(props.draft), {
    draggable: true,
    title: 'Stationsentwurf',
    icon: treePin('+', 'draft'),
  }).on('dragend', (event: L.DragEndEvent) => place(event.target.getLatLng()))
    .addTo(draftLayer)
}

onMounted(() => {
  try {
    map = L.map(container.value!).setView([51.1, 10.4], 6)
    map.createPane('liveLocation').style.zIndex = '625' // Above station pins, below tooltips.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      referrerPolicy: 'origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).on('tileerror', () => { tileError.value = true })
      .on('tileload', () => { tileError.value = false })
      .addTo(map)
    stopsLayer = L.layerGroup().addTo(map)
    locationLayer = L.layerGroup().addTo(map)
    draftLayer = L.layerGroup().addTo(map)
    map.on('click', (event: L.LeafletMouseEvent) => {
      if (props.editable) place(event.latlng)
    })
    zoomToPoint(props.focusPoint)
    drawStops()
    drawLocation()
    drawDraft()
  } catch {
    map?.remove()
    map = undefined
    failed.value = true
  }
})

watch([
  () => JSON.stringify(props.stops),
  () => JSON.stringify([props.location, props.stale]),
], ([stops], [previousStops]) => {
  if (!map) return
  if (stops !== previousStops) drawStops()
  drawLocation()
})
watch(() => [props.draft, props.editable], () => { if (map) drawDraft() })
watch(() => props.focusPoint, zoomToPoint)
onBeforeUnmount(() => map?.remove())
</script>

<template>
  <div
    :class="fullscreen ? 'fullscreen-map absolute inset-0' : 'relative flex flex-col gap-3'"
    :style="{ '--live-location-color': liveLocationColor, '--map-bottom': fullscreen ? `${bottomInset}px` : undefined }"
  >
    <div
      v-show="!failed"
      ref="container"
      class="isolate w-full bg-muted"
      :class="fullscreen ? 'h-full' : 'h-80 rounded-lg'"
      aria-label="Tourkarte"
    />
    <p v-if="failed || tileError" class="muted map-notice" role="status">Die Karte ist zurzeit nicht vollständig verfügbar.</p>
    <div v-if="!failed && (stops.length || location)" class="map-actions flex gap-2">
      <UButton
        class="size-11 justify-center"
        :class="{ 'bg-default': !fullscreen }"
        color="neutral"
        variant="outline"
        aria-label="Route und Standort anzeigen"
        title="Route und Standort anzeigen"
        @click="fitRoute"
      >
        <svg aria-hidden="true" class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3m-5 13h3a2 2 0 0 0 2-2v-3M8 21H5a2 2 0 0 1-2-2v-3" />
        </svg>
      </UButton>
      <UButton
        v-if="hasLiveLocation"
        class="size-11 justify-center"
        :class="{ 'bg-default': !fullscreen }"
        color="neutral"
        variant="outline"
        aria-label="Live-Standort zentrieren"
        title="Live-Standort zentrieren"
        @click="centerLiveLocation"
      >
        <svg aria-hidden="true" class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
        </svg>
      </UButton>
    </div>
  </div>
</template>

<style scoped>
.fullscreen-map :deep(.leaflet-top) {
  top: env(safe-area-inset-top);
}

.fullscreen-map :deep(.leaflet-bottom) {
  bottom: var(--map-bottom);
}

.map-actions {
  position: absolute;
  top: 10px;
  right: 10px;
}

.fullscreen-map .map-actions {
  top: calc(env(safe-area-inset-top) + 10px);
}

.map-actions > button {
  box-shadow: var(--shadow-sm);
}

  .fullscreen-map .map-notice {
  position: absolute;
  right: 10px;
  bottom: calc(var(--map-bottom) + 1.5rem);
  left: 10px;
  width: fit-content;
  padding: 0.25rem 0.5rem;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  pointer-events: none;
}

@media (prefers-reduced-motion: no-preference) {
  :deep(.live-location-ping) {
    transform-box: fill-box;
    transform-origin: center;
    animation: live-location-ping 1.8s ease-out infinite;
  }

  :deep(.stop-pin--with-group::before) {
    position: absolute;
    border-radius: 50%;
    background: var(--live-location-color);
    content: '';
    pointer-events: none;
    animation: station-location-ping 1.8s ease-out infinite;
  }
}

@keyframes live-location-ping {
  to {
    transform: scale(2.2);
    opacity: 0;
  }
}

@keyframes station-location-ping {
  from {
    inset: calc(50% - 8px);
    opacity: 0.8;
  }
  to {
    inset: -9px;
    opacity: 0;
  }
}

:deep(.stop-pin svg) {
  position: relative;
  display: block;
  width: 100%;
  overflow: visible;
  filter: drop-shadow(0 1px 2px rgb(0 0 0 / 35%));
}

:deep(.stop-pin path) {
  fill: #234b42;
  stroke: white;
  stroke-width: 4;
  stroke-linejoin: round;
}

:deep(.stop-pin--current path) {
  fill: var(--ui-primary);
}

:deep(.stop-pin--draft path) {
  fill: #854d0e;
}

:deep(.stop-pin text) {
  fill: white;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
}

:deep(.stop-pin--current text) {
  fill: var(--ui-color-primary-950);
}
</style>
