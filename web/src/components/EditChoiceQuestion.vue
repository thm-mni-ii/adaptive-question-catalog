<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type Question from '@/model/Question'
import type { Choice } from '@/model/questionTypes/Choice'
import { createConfiguration } from '@/composables/questionDraft'

const props = defineProps<{
  question: Question
}>()

const emit = defineEmits<{
  (e: 'update', question: Question): void
}>()

function isChoiceConfiguration(config: any): config is Choice {
  return config && typeof config === 'object' && Array.isArray(config.optionRows)
}

function normalizeChoiceQuestion(q: Question): Question {
  const copy = JSON.parse(JSON.stringify(q)) as Question
  if (!isChoiceConfiguration(copy.questionConfiguration)) {
    copy.questionConfiguration = createConfiguration('Choice')
  } else {
    const correctRowCount = copy.questionConfiguration.optionRows.filter(
      (row) => row.correctAnswers?.length > 0
    ).length
    copy.questionConfiguration.answerMode =
      copy.questionConfiguration.answerMode ??
      (copy.questionConfiguration.multipleRow || correctRowCount > 1 ? 'multiple' : 'single')
    copy.questionConfiguration.multipleRow = copy.questionConfiguration.answerMode === 'multiple'
    copy.questionConfiguration.multipleColumn = false
    if (!copy.questionConfiguration.answerColumns || copy.questionConfiguration.answerColumns.length === 0) {
      copy.questionConfiguration.answerColumns = [{ id: 1, name: '' }]
    }
    if (!copy.questionConfiguration.optionRows || copy.questionConfiguration.optionRows.length === 0) {
      copy.questionConfiguration.optionRows = [{ id: 1, text: '', correctAnswers: [] }]
    }
  }
  return copy
}

const localQuestion = ref<Question>(normalizeChoiceQuestion(props.question))

watch(
  () => props.question,
  (newQuestion) => {
    const normalized = normalizeChoiceQuestion(newQuestion)
    if (JSON.stringify(localQuestion.value) !== JSON.stringify(normalized)) {
      localQuestion.value = normalized
    }
  },
  { deep: true }
)

watch(
  localQuestion,
  (updatedQuestion) => {
    if (isChoiceConfiguration(updatedQuestion.questionConfiguration)) {
      updatedQuestion.questionConfiguration.multipleRow =
        updatedQuestion.questionConfiguration.answerMode === 'multiple'
    }
    emit('update', updatedQuestion)
  },
  { deep: true }
)

const addOptionRow = () => {
  if (isChoiceConfiguration(localQuestion.value.questionConfiguration)) {
    const rows = localQuestion.value.questionConfiguration.optionRows
    const nextId = rows.length > 0 ? Math.max(...rows.map((r) => r.id)) + 1 : 1
    rows.push({
      id: nextId,
      text: '',
      correctAnswers: []
    })
  }
}

const deleteOption = (index: number) => {
  if (isChoiceConfiguration(localQuestion.value.questionConfiguration)) {
    localQuestion.value.questionConfiguration.optionRows.splice(index, 1)
  }
}

const isCorrectAnswer = (optionIndex: number) => {
  if (isChoiceConfiguration(localQuestion.value.questionConfiguration)) {
    const row = localQuestion.value.questionConfiguration.optionRows[optionIndex]
    const columnId = localQuestion.value.questionConfiguration.answerColumns[0]?.id ?? 1
    return row?.correctAnswers?.includes(columnId) ?? false
  }
  return false
}

const toggleCorrectAnswer = (optionIndex: number, isSelected: boolean) => {
  if (isChoiceConfiguration(localQuestion.value.questionConfiguration)) {
    const row = localQuestion.value.questionConfiguration.optionRows[optionIndex]
    if (!row) return
    const columnId = localQuestion.value.questionConfiguration.answerColumns[0]?.id ?? 1
    if (isSelected) {
      if (localQuestion.value.questionConfiguration.answerMode === 'single') {
        localQuestion.value.questionConfiguration.optionRows.forEach((option) => {
          option.correctAnswers = option.correctAnswers.filter((id) => id !== columnId)
        })
      }
      if (!row.correctAnswers.includes(columnId)) {
        row.correctAnswers.push(columnId)
      }
    } else {
      row.correctAnswers = row.correctAnswers.filter((id) => id !== columnId)
    }
  }
}

/** Enter springt zur nächsten Antwort und legt am Ende eine neue an. */
const focusNextOption = async (index: number) => {
  if (index === localQuestion.value.questionConfiguration.optionRows.length - 1) addOptionRow()
  await nextTick()
  document.getElementById(`answer-${index + 1}`)?.focus()
}
</script>

<template>
  <div class="mt-4">
    <v-radio-group
      v-model="localQuestion.questionConfiguration.answerMode"
      inline
      hide-details
      color="primary"
      class="mb-3"
    >
      <v-radio label="Eine richtige Antwort" value="single" />
      <v-radio label="Mehrere richtige Antworten" value="multiple" />
    </v-radio-group>

    <p class="text-body-2 text-medium-emphasis mb-3">
      Richtige Antworten links anhaken. Leere Zeilen werden nicht gespeichert.
    </p>

    <div
      v-for="(option, optionIndex) in localQuestion.questionConfiguration.optionRows"
      :key="option.id"
      class="d-flex align-center ga-2 mb-3"
    >
      <v-checkbox
        :model-value="isCorrectAnswer(optionIndex)"
        color="primary"
        density="compact"
        hide-details
        :aria-label="`Antwort ${optionIndex + 1} ist richtig`"
        class="flex-shrink-0"
        @update:model-value="(val) => toggleCorrectAnswer(optionIndex, !!val)"
      >
        <v-tooltip activator="parent" location="top">Als richtige Antwort markieren</v-tooltip>
      </v-checkbox>

      <v-textarea
        :id="`answer-${optionIndex}`"
        v-model="option.text"
        variant="outlined"
        rows="1"
        auto-grow
        :label="`Antwort ${optionIndex + 1}`"
        density="compact"
        hide-details
        @keydown.enter.prevent="focusNextOption(optionIndex)"
      />

      <v-btn
        icon="mdi-delete-outline"
        variant="text"
        density="comfortable"
        :aria-label="`Antwort ${optionIndex + 1} entfernen`"
        :disabled="localQuestion.questionConfiguration.optionRows.length <= 1"
        @click="deleteOption(optionIndex)"
      >
        <v-icon icon="mdi-delete-outline" />
        <v-tooltip activator="parent" location="top">
          {{
            localQuestion.questionConfiguration.optionRows.length <= 1
              ? 'Es muss mindestens eine Antwortoption geben'
              : 'Antwort entfernen'
          }}
        </v-tooltip>
      </v-btn>
    </div>

    <v-btn
      variant="tonal"
      prepend-icon="mdi-plus"
      class="mt-2"
      @click="addOptionRow"
    >
      Antwort hinzufügen
    </v-btn>
  </div>
</template>
