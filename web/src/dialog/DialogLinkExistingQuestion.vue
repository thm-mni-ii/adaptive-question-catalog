<template>
  <v-dialog
    v-model="isOpen"
    max-width="900"
    scrollable
    @update:model-value="!$event && _cancel()"
  >
    <v-card>
      <div>
        <v-card-title class="d-flex justify-space-between align-center">
          <span class="text-h6 font-weight-bold">Vorhandene Aufgaben zuordnen</span>
          <v-btn icon variant="text" aria-label="Schließen" @click="_cancel">
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-subtitle class="text-wrap mb-4">
          Die gewählten Aufgaben üben dann auch „{{ competencyName }}“. Ihre bisherigen Kompetenzen
          bleiben erhalten.
        </v-card-subtitle>
      </div>

      <v-divider />
      <v-card-text class="pa-0">
        <v-data-table
          v-model="questionIdsToLink"
          :headers="headers"
          :items="linkableQuestions"
          :search="search"
          item-value="id"
          show-select
          density="comfortable"
          items-per-page="10"
          items-per-page-text="Aufgaben pro Seite"
        >
          <template #top>
            <v-text-field
              v-model="search"
              autofocus
              prepend-inner-icon="mdi-magnify"
              label="Aufgabe suchen"
              placeholder="Aufgabe suchen"
              variant="outlined"
              density="comfortable"
              single-line
              hide-details
              clearable
              class="pa-4 pb-2"
            />
          </template>
          <!-- eslint-disable-next-line vue/valid-v-slot -->
          <template #item.questionType="{ item }">
            <v-chip size="small" variant="tonal" :prepend-icon="getQuestionTypeMeta(item).icon">
              {{ getQuestionTypeMeta(item).label }}
            </v-chip>
          </template>
          <template #no-data>
            <span class="text-medium-emphasis">
              {{
                search
                  ? 'Keine Aufgabe gefunden.'
                  : 'Alle Aufgaben sind dieser Kompetenz bereits zugeordnet.'
              }}
            </span>
          </template>
        </v-data-table>
      </v-card-text>
      <v-divider />
      <v-card-actions class="pa-4">
        <span class="text-caption text-medium-emphasis">
          {{ questionIdsToLink.length }} ausgewählt
        </span>
        <v-spacer />
        <v-btn variant="text" @click="_cancel">Abbrechen</v-btn>
        <v-btn
          color="primary"
          variant="flat"
          :disabled="questionIdsToLink.length === 0"
          @click="_confirm"
        >
          Zuordnen
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Competency, Question } from '@/model/types'
import { getQuestionTypeMeta } from '@/composables/questionTypeMeta'

const isOpen = ref(false)
const search = ref('')
const questionIdsToLink = ref<string[]>([])
const competencyName = ref('')
const allQuestions = ref<Question[]>([])
const excludedCompetencyId = ref<string>()

const resolvePromise: any = ref(undefined)

const headers = [
  { title: 'Aufgabe', key: 'text' },
  { title: 'Typ', key: 'questionType', width: 180 }
]

const linkableQuestions = computed(() => {
  const competencyId = excludedCompetencyId.value
  if (!competencyId) return []
  return allQuestions.value.filter((question) => !question.competencyIds.includes(competencyId))
})

const openDialog = (competency: Competency, questions: Question[]) => {
  competencyName.value = competency.name
  excludedCompetencyId.value = competency.id
  allQuestions.value = questions
  search.value = ''
  questionIdsToLink.value = []
  isOpen.value = true

  return new Promise((resolve) => {
    resolvePromise.value = resolve
  })
}

const _confirm = () => {
  isOpen.value = false
  resolvePromise.value && resolvePromise.value(questionIdsToLink.value)
}

const _cancel = () => {
  isOpen.value = false
  resolvePromise.value && resolvePromise.value(false)
}

defineExpose({
  openDialog
})
</script>
