<script setup lang="ts">
import AppIcon from '~/components/AppIcon.vue'
import Brand from '~/components/Brand.vue'

const { t } = useI18n()
useSeoMeta({
  title: () => t('landing.seoTitle'),
  description: () => t('landing.seoDescription'),
})
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 sm:px-8">
    <header class="py-5 sm:py-7">
      <Brand :height="48" />
    </header>

    <section aria-labelledby="landing-title" class="rounded-3xl border border-default bg-linear-to-b from-success/10 to-default px-6 pt-10 pb-8 sm:px-12 sm:py-14">
      <h1 id="landing-title" class="text-[1.625rem] leading-[1.08] tracking-tight text-highlighted sm:text-5xl">
        {{ $t('landing.headline') }}
      </h1>
      <h2 class="mt-2 text-xl leading-tight tracking-tight text-toned sm:text-3xl">
        {{ $t('landing.tagline') }}
      </h2>
      <p class="mt-5 max-w-md text-base leading-relaxed text-toned">
        {{ $t('landing.intro') }}
      </p>
      <UButton to="/admin" size="lg" class="mt-7 w-full justify-center sm:w-auto">
        {{ $t('landing.planTour') }}
        <AppIcon name="arrow-right" class="size-5" />
      </UButton>
    </section>

    <section :aria-label="$t('landing.howItWorks')" class="grid gap-4 py-6 sm:grid-cols-2 sm:py-8">
      <div class="rounded-2xl border border-default bg-default p-5 sm:p-6">
        <p class="mb-2 text-xs font-semibold tracking-wider text-muted uppercase">{{ $t('landing.forLeaders') }}</p>
        <h2>{{ $t('landing.leaderHeading') }}</h2>
        <p class="mt-2 text-sm leading-relaxed text-muted">
          {{ $t('landing.leaderDescription') }}
        </p>
      </div>
      <div class="rounded-2xl border border-default bg-default p-5 sm:p-6">
        <p class="mb-2 text-xs font-semibold tracking-wider text-muted uppercase">{{ $t('landing.forGuests') }}</p>
        <h2>{{ $t('landing.guestHeading') }}</h2>
        <p class="mt-2 text-sm leading-relaxed text-muted">
          {{ $t('landing.guestDescription') }}
        </p>
      </div>
    </section>
  </div>
</template>
