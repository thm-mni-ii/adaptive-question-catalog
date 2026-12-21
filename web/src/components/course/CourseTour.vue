<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

/** Kurze, jederzeit abbrechbare Einführung. Hebt nacheinander Bereiche mit `data-tour` hervor. */
const emit = defineEmits<{ (e: 'close'): void }>()

const allSteps = [
  {
    target: 'tree',
    title: 'Der Aufbau des Kurses',
    text: 'Kompetenzen beschreiben, was Lernende können sollen. Jede Kompetenz lässt sich in Unterkompetenzen aufteilen. Die Zahl zeigt, wie viele Aufgaben es dazu gibt.'
  },
  {
    target: 'add-competency',
    title: 'Kompetenzen anlegen',
    text: '„Neu“ öffnet einen Dialog für eine neue Kompetenz. Ist sie ausgewählt, lassen sich rechts Unterkompetenzen ergänzen.'
  },
  {
    target: 'detail',
    title: 'Details zur Auswahl',
    text: 'Ein Klick auf eine Kompetenz links zeigt hier ihre Aufgaben. Ein Klick auf eine Aufgabe öffnet sie zum Bearbeiten.'
  },
  {
    target: 'add-question',
    title: 'Aufgaben erstellen',
    text: 'Zur Auswahl stehen Multiple Choice, Matrix, Lückentext und Zuordnung. Vor dem Speichern lässt sich die Aufgabe in der Vorschau ausprobieren.'
  },
  {
    target: 'tabs',
    title: 'Übung einstellen',
    text: '„Einstellungen“ legt fest, wie lang eine Übung ist und wie genau sie den Lernstand bestimmt. Ohne Änderung gilt der Standard.'
  },
  {
    target: 'preview',
    title: 'Vorschau des Kurses',
    text: 'Zeigt den Kurs so, wie er für Lernende aussieht. Dort lässt sich auch eine Übung durchspielen.'
  }
]

const steps = ref(allSteps)
const index = ref(0)
const box = ref({ top: 0, left: 0, width: 0, height: 0 })
const card = ref<HTMLElement>()
const cardStyle = ref<Record<string, string>>({})
const step = computed(() => steps.value[index.value])

const find = (target: string) => document.querySelector<HTMLElement>(`[data-tour="${target}"]`)

function place() {
  const element = step.value && find(step.value.target)
  if (!element) return
  const rect = element.getBoundingClientRect()
  const pad = 6
  const top = Math.max(4, rect.top - pad)
  const left = Math.max(4, rect.left - pad)
  box.value = {
    top,
    left,
    width: Math.min(window.innerWidth - 4, rect.right + pad) - left,
    height: Math.min(window.innerHeight - 4, rect.bottom + pad) - top
  }
  const width = Math.min(340, window.innerWidth - 24)
  const height = card.value?.offsetHeight ?? 200
  const { width: w, height: h } = box.value
  const clampX = (x: number) => Math.min(Math.max(12, x), window.innerWidth - width - 12)
  const clampY = (y: number) => Math.min(Math.max(12, y), window.innerHeight - height - 12)
  let x = clampX(left)
  let y = top + h + 12
  if (left + w + width + 24 < window.innerWidth) {
    x = left + w + 12
    y = top
  } else if (y + height > window.innerHeight) {
    y = top - height - 12
    if (y < 12) {
      // Kein Platz daneben: unten rechts in den hervorgehobenen Bereich legen.
      x = left + w - width - 12
      y = window.innerHeight - height - 12
    }
  }
  cardStyle.value = { top: `${clampY(y)}px`, left: `${clampX(x)}px`, width: `${width}px` }
}

async function show(next: number) {
  if (next >= steps.value.length) return emit('close')
  index.value = next
  await nextTick()
  find(step.value.target)?.scrollIntoView({ block: 'nearest' })
  place()
  card.value?.focus()
}

onMounted(() => {
  steps.value = allSteps.filter((item) => find(item.target))
  window.addEventListener('resize', place)
  window.addEventListener('scroll', place, true)
  void show(0)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', place)
  window.removeEventListener('scroll', place, true)
})
</script>

<template>
  <div v-if="step" class="tour" @keydown.esc="emit('close')">
    <div
      class="tour__spot"
      :style="{
        top: `${box.top}px`,
        left: `${box.left}px`,
        width: `${box.width}px`,
        height: `${box.height}px`
      }"
    />
    <div
      ref="card"
      class="tour__card"
      :style="cardStyle"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      tabindex="-1"
    >
      <div class="text-body-2 text-medium-emphasis mb-1">{{ index + 1 }} von {{ steps.length }}</div>
      <h2 id="tour-title" class="text-h6 font-weight-bold mb-1">{{ step.title }}</h2>
      <p class="text-body-1 mb-4">{{ step.text }}</p>
      <div class="d-flex align-center ga-2">
        <v-btn variant="text" size="small" @click="emit('close')">Beenden</v-btn>
        <v-spacer />
        <v-btn v-if="index > 0" variant="text" @click="show(index - 1)">Zurück</v-btn>
        <v-btn color="primary" variant="flat" @click="show(index + 1)">
          {{ index === steps.length - 1 ? 'Fertig' : 'Weiter' }}
        </v-btn>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tour {
  position: fixed;
  inset: 0;
  z-index: 2400;
}

.tour__spot {
  position: absolute;
  border-radius: 12px;
  box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.55);
  transition: all 0.2s ease;
}

.tour__card {
  position: absolute;
  padding: 20px;
  border-radius: 12px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.3);
  outline: none;
}

@media (prefers-reduced-motion: reduce) {
  .tour__spot {
    transition: none;
  }
}
</style>
