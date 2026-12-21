<script setup lang="ts">
import type { AdminTour, TourAction } from '#shared/types/tour'
import AppIcon from '~/components/AppIcon.vue'

const { t } = useI18n()
const props = defineProps<{
  tour: Pick<AdminTour, 'stops' | 'currentStopId' | 'nextStopId' | 'canUndoStart' | 'canUndoAdvance'>
  busy: boolean
}>()
const emit = defineEmits<{ action: [action: Exclude<TourAction, 'start'>] }>()
const currentStop = computed(() => props.tour.stops.find(stop => stop.id === props.tour.currentStopId))
const undoAction = computed(() => props.tour.canUndoStart ? 'undo-start' : 'undo-advance')
const undoLabel = computed(() => props.tour.canUndoStart ? t('controls.undoStart') : t('controls.undoAdvance'))
</script>

<template>
  <div class="flex min-h-11 items-center gap-2" role="group" :aria-label="$t('controls.region')">
    <UTooltip v-if="tour.canUndoStart || tour.canUndoAdvance" :text="undoLabel">
      <UButton class="size-11 shrink-0 justify-center" :disabled="busy" color="neutral" variant="ghost" :aria-label="undoLabel" @click="emit('action', undoAction)">
        <AppIcon name="undo" class="size-5" />
      </UButton>
    </UTooltip>
    <div v-if="tour.currentStopId" class="min-w-0 flex-1 wrap-anywhere text-left">
      <p class="muted">{{ $t('controls.currentStop') }}</p>
      <p class="text-sm text-highlighted">{{ currentStop?.label }}</p>
    </div>
    <div v-if="tour.currentStopId" class="flex shrink-0 items-center gap-1">
      <UTooltip :text="$t('controls.skip')">
        <UButton class="size-11 justify-center" :disabled="busy" color="neutral" variant="outline" :aria-label="$t('controls.skip')" @click="emit('action', 'skip')">
          <AppIcon name="skip" class="size-5" />
        </UButton>
      </UTooltip>
      <UTooltip :text="$t('controls.advance')">
        <UButton class="size-11 justify-center" :disabled="busy" :aria-label="$t('controls.advance')" @click="emit('action', 'advance')">
          <AppIcon name="arrow-right" class="size-5" />
        </UButton>
      </UTooltip>
    </div>
    <UPopover v-else-if="!tour.nextStopId" :content="{ align: 'end' }">
      <UButton
        class="ms-auto min-h-11 whitespace-nowrap"
        size="sm" :disabled="busy" color="error" variant="outline"
      >
        {{ $t('controls.finish') }}
      </UButton>
      <template #content="{ close }">
        <div class="stack w-72 max-w-[calc(100vw-2rem)] p-4">
          <h3 class="font-semibold">{{ $t('controls.finishQuestion') }}</h3>
          <p class="muted">{{ $t('controls.finishHelp') }}</p>
          <div class="actions justify-end">
            <UButton color="neutral" variant="ghost" @click="close">{{ $t('common.cancel') }}</UButton>
            <UButton :disabled="busy" color="error" @click="close(); emit('action', 'finish')">{{ $t('controls.finish') }}</UButton>
          </div>
        </div>
      </template>
    </UPopover>
  </div>
</template>
