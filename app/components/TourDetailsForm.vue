<script setup lang="ts">
const details = defineModel<{ name: string, plannedDate: string, plannedTime: string, groupSize: number | null }>({ required: true })
defineProps<{ busy: boolean, button: string, readonly?: boolean, hideSubmit?: boolean }>()
defineEmits<{ save: [] }>()
</script>

<template>
  <form class="stack" @submit.prevent="!readonly && !hideSubmit && $emit('save')">
    <UFormField :label="$t('details.tourName')" required>
      <UInput v-model="details.name" class="w-full" required maxlength="120" :disabled="busy" :readonly="readonly" />
    </UFormField>
    <div class="fields">
      <UFormField :label="$t('details.startDate')" required>
        <UInput v-model="details.plannedDate" type="date" class="w-full" required :disabled="busy" :readonly="readonly" />
      </UFormField>
      <UFormField :label="$t('details.startTime')">
        <UInput v-model="details.plannedTime" type="time" class="w-full" :disabled="busy" :readonly="readonly" />
      </UFormField>
    </div>
    <UFormField :label="$t('details.groupSize')">
      <UInput
        v-model.nullable="details.groupSize" type="number" min="1" step="1" :max="Number.MAX_SAFE_INTEGER"
        class="w-full sm:w-auto" :disabled="busy" :readonly="readonly"
      />
    </UFormField>
    <UButton v-if="!readonly && !hideSubmit" type="submit" :loading="busy">{{ button }}</UButton>
  </form>
</template>
