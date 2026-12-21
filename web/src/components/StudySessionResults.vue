<script setup lang="ts">
import { computed } from 'vue'
import type { AnswerRecord, Competency } from '@/model/types'

const props = defineProps<{
  competencies: Competency[]
  history: AnswerRecord[]
  completionMessage?: string
  isStarting?: boolean
}>()

defineEmits<{
  (e: 'again'): void
  (e: 'back'): void
}>()

const correctCount = computed(() => props.history.filter((answer) => answer.score === 1).length)
const summary = computed(() => {
  const total = props.history.length
  return `${total} ${total === 1 ? 'Aufgabe' : 'Aufgaben'} beantwortet, ${correctCount.value} davon ganz richtig.`
})

const results = computed(() => {
  const answersByCompetency = new Map<string, AnswerRecord[]>()
  for (const answer of props.history) {
    for (const id of new Set(answer.competencyIds)) {
      answersByCompetency.set(id, [...(answersByCompetency.get(id) ?? []), answer])
    }
  }
  const nameById = new Map(props.competencies.map((item) => [item.id, item.name]))
  return [...answersByCompetency]
    .map(([id, answers]) => ({
      id,
      name: nameById.get(id) ?? id,
      total: answers.length,
      correct: answers.filter((answer) => answer.score === 1).length,
      score: answers.reduce((sum, answer) => sum + answer.score, 0) / answers.length
    }))
    .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name))
})

const groups = computed(() =>
  [
    {
      title: 'Hier lohnt sich mehr Übung',
      icon: 'mdi-refresh',
      color: 'warning',
      items: results.value.filter((item) => item.score < 0.75)
    },
    {
      title: 'Das hat geklappt',
      icon: 'mdi-check-circle',
      color: 'primary',
      items: results.value.filter((item) => item.score >= 0.75)
    }
  ].filter((group) => group.items.length > 0)
)
</script>

<template>
  <v-card flat border rounded="lg" class="pa-6 pa-sm-8">
    <template v-if="history.length">
      <h1 class="text-h4 font-weight-bold mb-2">Übung abgeschlossen</h1>
      <p class="text-h6 font-weight-regular mb-2">{{ summary }}</p>
      <p v-if="completionMessage" class="text-body-1 text-medium-emphasis mb-6">
        {{ completionMessage }}
      </p>

      <section v-for="group in groups" :key="group.title" class="mb-6">
        <h2 class="d-flex align-center text-subtitle-1 font-weight-bold mb-1">
          <v-icon :icon="group.icon" :color="group.color" size="22" class="mr-2" />
          {{ group.title }}
        </h2>
        <div
          v-for="item in group.items"
          :key="item.id"
          class="result d-flex align-center flex-wrap ga-2 py-3"
        >
          <span class="result__name text-body-1">{{ item.name }}</span>
          <span class="text-body-2 text-medium-emphasis">
            {{ item.correct }} von {{ item.total }} ganz richtig
          </span>
        </div>
      </section>
    </template>

    <template v-else>
      <h1 class="text-h5 font-weight-bold mb-2">Gerade gibt es nichts Neues zu üben</h1>
      <p class="text-body-1 mb-6">
        {{ completionMessage }}
        Der Lernstand im Kurs zeigt, wie es um die einzelnen Kompetenzen steht.
      </p>
    </template>

    <div class="d-flex flex-wrap ga-3 mt-2">
      <v-btn
        v-if="history.length"
        color="primary"
        size="large"
        prepend-icon="mdi-play"
        :loading="isStarting"
        @click="$emit('again')"
      >
        Noch eine Übung
      </v-btn>
      <v-btn
        :variant="history.length ? 'text' : 'flat'"
        color="primary"
        size="large"
        :disabled="isStarting"
        @click="$emit('back')"
      >
        Zum Lernstand
      </v-btn>
    </div>
  </v-card>
</template>

<style scoped>
.result {
  border-bottom: 1px solid rgb(var(--v-theme-app-border));
}

.result__name {
  flex: 1 1 240px;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
