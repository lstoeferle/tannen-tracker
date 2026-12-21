<script setup lang="ts">
const open = defineModel<boolean>({ default: true })
const emit = defineEmits<{ resize: [height: number] }>()
const contentId = useId()
const sheet = useTemplateRef('sheet')
const dragHeight = ref<number>()
let gesture: {
  source: 'header' | 'content'
  id: number
  x: number
  y: number
  contentHeight: number
} | undefined

const headerAttrs = {
  class: 'shrink-0',
  style: { touchAction: 'pan-x pinch-zoom' },
  onPointerdown: startSheetGesture,
  onPointermove: moveSheetGesture,
  onPointerup: finishSheetGesture,
  onPointercancel: resetSheetGesture,
}
const contentAttrs = computed(() => {
  const maxHeight = dragHeight.value ?? (open.value ? undefined : 0)
  return {
    id: contentId,
    inert: !open.value,
    style: { maxHeight: maxHeight === undefined ? undefined : `${maxHeight}px` },
    class: 'min-h-0 overflow-y-auto overscroll-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
    onTouchstart: startContentGesture,
    onTouchmove: moveContentGesture,
    onTouchend: finishContentGesture,
    onTouchcancel: resetSheetGesture,
  }
})

watch(sheet, (element, _, onCleanup) => {
  if (!element) return

  const measure = () => emit('resize', Math.ceil(element.getBoundingClientRect().height))
  const observer = new ResizeObserver(measure)
  observer.observe(element)
  measure()
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

function startSheetGesture(event: PointerEvent) {
  if (!event.isPrimary || event.pointerType === 'mouse') return
  resetSheetGesture()

  gesture = {
    source: 'header',
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    contentHeight: sheet.value?.ownerDocument.getElementById(contentId)?.clientHeight ?? 0,
  }
}

function moveSheetGesture(event: PointerEvent) {
  const start = gesture
  if (start?.source !== 'header' || event.pointerId !== start.id) return

  const vertical = event.clientY - start.y
  const horizontal = event.clientX - start.x
  if (dragHeight.value === undefined && (Math.abs(vertical) < 8 || Math.abs(vertical) <= Math.abs(horizontal))) return

  dragHeight.value = Math.max(0, start.contentHeight - vertical)
}

function resetSheetGesture() {
  gesture = undefined
  dragHeight.value = undefined
}

function finishSheetGesture(event: PointerEvent) {
  if (gesture?.source !== 'header' || event.pointerId !== gesture.id) return
  finishGesture(event.clientX, event.clientY)
}

function startContentGesture(event: TouchEvent) {
  if (gesture?.source === 'header') return
  resetSheetGesture()

  const content = event.currentTarget as HTMLElement
  const touch = event.touches[0]
  if (event.touches.length !== 1 || !touch || content.scrollTop > 0) return

  gesture = {
    source: 'content',
    id: touch.identifier,
    x: touch.clientX,
    y: touch.clientY,
    contentHeight: content.clientHeight,
  }
}

function moveContentGesture(event: TouchEvent) {
  const start = gesture
  const touch = event.touches[0]
  if (start?.source !== 'content' || touch?.identifier !== start.id) return

  const vertical = touch.clientY - start.y
  const horizontal = touch.clientX - start.x
  if (dragHeight.value === undefined) {
    const content = event.currentTarget as HTMLElement
    if (content.scrollTop > 0 || vertical <= -8) {
      resetSheetGesture()
      return
    }
    if (vertical < 8 || vertical <= Math.abs(horizontal)) return
  }

  // The list cannot overscroll at the top, even if the browser owns the gesture.
  if (event.cancelable) event.preventDefault()
  dragHeight.value = start.contentHeight - Math.min(start.contentHeight, Math.max(0, vertical))
}

function finishContentGesture(event: TouchEvent) {
  const touch = event.changedTouches[0]
  if (gesture?.source !== 'content' || touch?.identifier !== gesture.id) return
  if (dragHeight.value === undefined) resetSheetGesture()
  else finishGesture(touch.clientX, touch.clientY)
}

function finishGesture(x: number, y: number) {
  const start = gesture
  if (!start) return
  resetSheetGesture()

  const horizontal = x - start.x
  const vertical = y - start.y
  if (Math.abs(vertical) >= 40 && Math.abs(vertical) > Math.abs(horizontal)) {
    open.value = vertical < 0
  }
}
</script>

<template>
  <section
    ref="sheet"
    class="bottom-sheet absolute inset-x-0 bottom-0 mx-auto flex flex-col overflow-hidden rounded-t-2xl border border-b-0 border-default bg-default shadow-xl"
    :class="{ 'max-h-[60dvh]': open || dragHeight !== undefined }"
  >
    <slot :open="open" :header-attrs="headerAttrs" :content-attrs="contentAttrs" />
  </section>
</template>

<style scoped>
.bottom-sheet {
  padding-bottom: env(safe-area-inset-bottom);
}
</style>
