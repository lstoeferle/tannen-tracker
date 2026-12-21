<script setup lang="ts">
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Coordinates, LocationFix, StopStatus, TourStop } from '#shared/types/tour'
import treePinSvg from '~/assets/icons/tree-pin.svg?raw'
import AppIcon from '~/components/AppIcon.vue'

const { t, d } = useI18n()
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

function treePin(stop: number | '+', status: StopStatus | 'draft') {
  const label = String(stop)
  const fontSize = Math.min(30, 96 / label.length)
  return L.divIcon({
    className: `stop-pin stop-pin--${status}`,
    html: treePinSvg.replace('__FONT_SIZE__', String(fontSize)).replace('__LABEL__', label),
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
      icon: treePin(index + 1, stop.status),
      title: stop.label,
      alt: stop.label,
      opacity: ['visited', 'skipped'].includes(stop.status) ? 0.6 : 1,
    }).bindTooltip(stopTooltip(stop.label)).addTo(stopsLayer)
    if (stop.status === 'current') currentStopMarker = marker
  }
  if (!fitted) fitRoute()
}

function locationTooltip(location: LocationFix, stale = false) {
  const title = document.createElement('strong')
  title.textContent = stale ? t('map.lastKnown') : t('map.group')
  const timestamp = document.createElement('time')
  timestamp.className = 'text-[0.875em]'
  timestamp.dateTime = new Date(location.recordedAt).toISOString()
  timestamp.textContent = d(location.recordedAt, 'locationTimestamp')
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
    title: t('map.draft'),
    alt: t('map.draft'),
    icon: treePin('+', 'draft'),
  }).on('dragend', (event: L.DragEndEvent) => place(event.target.getLatLng()))
    .addTo(draftLayer)
}

onMounted(() => {
  try {
    map = L.map(container.value!, { zoomControl: false }).setView([51.1, 10.4], 6)
    L.control.zoom({ zoomInTitle: t('map.zoomIn'), zoomOutTitle: t('map.zoomOut') }).addTo(map)
    map.createPane('liveLocation').style.zIndex = '625' // Above station pins, below tooltips.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: 'anonymous',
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
      :aria-label="$t('map.label')"
    />
    <p v-if="failed || tileError" class="muted map-notice" role="status">{{ $t('map.unavailable') }}</p>
    <div v-if="!failed && (stops.length || location)" class="map-actions flex gap-2">
      <UButton
        class="size-11 justify-center"
        :class="{ 'bg-default': !fullscreen }"
        color="neutral"
        variant="outline"
        :aria-label="$t('map.fitRoute')"
        :title="$t('map.fitRoute')"
        @click="fitRoute"
      >
        <AppIcon name="fit-route" class="size-5" />
      </UButton>
      <UButton
        v-if="hasLiveLocation"
        class="size-11 justify-center"
        :class="{ 'bg-default': !fullscreen }"
        color="neutral"
        variant="outline"
        :aria-label="$t('map.centerLocation')"
        :title="$t('map.centerLocation')"
        @click="centerLiveLocation"
      >
        <AppIcon name="locate" class="size-5" />
      </UButton>
    </div>
  </div>
</template>

<style scoped>
.fullscreen-map :deep(.leaflet-top) {
  top: env(safe-area-inset-top);
}

.fullscreen-map :deep(.leaflet-bottom) {
  bottom: max(var(--map-bottom), env(safe-area-inset-bottom));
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
  bottom: calc(max(var(--map-bottom), env(safe-area-inset-bottom)) + 1.5rem);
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
