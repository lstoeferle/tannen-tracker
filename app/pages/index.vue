<script setup lang="ts">
import Brand from '~/components/Brand.vue'

useSeoMeta({
  title: 'Christbaumloben gemeinsam unterwegs',
  description: 'Plane die Stationen deiner Christbaumloben-Tour und teile den Live-Standort der Gruppe per Gast-Link – ohne Konto für Gäste.',
})
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 sm:px-8">
    <header class="py-5 sm:py-7">
      <Brand :height="48" />
    </header>

    <section aria-labelledby="landing-title" class="rounded-3xl border border-default bg-linear-to-b from-success/10 to-default px-6 pt-10 pb-8 sm:px-12 sm:py-14">
      <h1 id="landing-title" class="text-[1.625rem] leading-[1.08] tracking-tight text-highlighted sm:text-5xl">
        Von Baum zu Baum.
      </h1>
      <h2 class="mt-2 text-xl leading-tight tracking-tight text-toned sm:text-3xl">
        Gemeinsam unterwegs.
      </h2>
      <p class="mt-5 max-w-md text-base leading-relaxed text-toned">
        Plane eure Stationen vorab. Unterwegs sehen Gäste auf der Karte, wo die Gruppe gerade ist und welche Station als Nächstes ansteht.
      </p>
      <UButton to="/admin" size="lg" class="mt-7 w-full justify-center sm:w-auto">
        Tour planen
        <svg aria-hidden="true" class="size-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M5 12h14m-7-7 7 7-7 7" />
        </svg>
      </UButton>
    </section>

    <section aria-label="So funktioniert Tannen-Tracker" class="grid gap-4 py-6 sm:grid-cols-2 sm:py-8">
      <div class="rounded-2xl border border-default bg-default p-5 sm:p-6">
        <p class="mb-2 text-xs font-semibold tracking-wider text-muted uppercase">Für die Tourleitung</p>
        <h2>Stationen planen und teilen</h2>
        <p class="mt-2 text-sm leading-relaxed text-muted">
          Lege die Reihenfolge der Stationen fest und verschicke den Gast-Link. Sobald die Tour läuft, steuerst du, welche Station aktuell ist.
        </p>
      </div>
      <div class="rounded-2xl border border-default bg-default p-5 sm:p-6">
        <p class="mb-2 text-xs font-semibold tracking-wider text-muted uppercase">Für Gäste</p>
        <h2>Mit dem Tour-Link dabei sein</h2>
        <p class="mt-2 text-sm leading-relaxed text-muted">
          Öffne den Link, den du von deiner Tourleitung bekommen hast. Dort findest du den geplanten Start und während der Tour den Live-Standort der Gruppe. Du brauchst kein Konto.
        </p>
      </div>
    </section>
  </div>
</template>
