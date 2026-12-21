<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type Question from '@/model/Question'
import type { Question as DomainQuestion } from '@/model/types'
import type { Choice } from '@/model/questionTypes/Choice'
import QuestionType from '@/enums/QuestionType'
import {
  createConfiguration,
  createQuestionDraft,
  getEditorType,
  MAX_QUESTION_TEXT,
  prepareQuestion,
  validateQuestion,
  type QuestionEditorType
} from '@/composables/questionDraft'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'
import questionService from '@/services/question.service'
import { apiErrorMessage } from '@/services/apiErrorMessage'
import DialogConfirm from '@/dialog/DialogConfirm.vue'
import EditChoiceQuestion from './EditChoiceQuestion.vue'
import EditFillInTheBlanks from './EditFillInTheBlanks.vue'
import EditMatchingQuestion from './EditMatchingQuestion.vue'
import EditMatrixQuestion from './EditMatrixQuestion.vue'
import QuestionCompetencies from './QuestionCompetencies.vue'
import QuestionInteraction from './QuestionInteraction.vue'

const props = defineProps<{
  inputQuestion?: Question
  isNew: boolean
  /** Vorbelegte Kompetenzen einer neuen Aufgabe. */
  presetCompetencyIds?: string[]
  /** Beschränkt die Kompetenzauswahl auf einen Kurs. */
  courseId?: string
  /** Bietet „Speichern und nächste“ an. */
  allowNext?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', question: Question, createNext: boolean): void
  (e: 'cancel'): void
}>()

const typeOptions: { title: string; value: QuestionEditorType; icon: string }[] = [
  { title: 'Multiple Choice', value: 'Choice', icon: 'mdi-format-list-checks' },
  { title: 'Matrix', value: 'Matrix', icon: 'mdi-table-check' },
  { title: 'Lückentext', value: 'FillInTheBlanks', icon: 'mdi-form-textbox' },
  { title: 'Zuordnung', value: 'Matching', icon: 'mdi-vector-link' }
]
const difficultyTicks = { 0: 'Leicht', 0.5: 'Mittel', 1: 'Schwer' }

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value))

const question = ref<Question>(
  props.inputQuestion
    ? {
        ...clone(props.inputQuestion),
        competencyIds: getQuestionCompetencyIds(props.inputQuestion as DomainQuestion)
      }
    : createQuestionDraft(props.presetCompetencyIds)
)
const type = ref<QuestionEditorType>(getEditorType(question.value))
const editorKey = ref(0)
const isSaving = ref(false)
const wasSubmitted = ref(false)
const saveError = ref('')
const previewResult = ref<boolean | null>(null)
const isPreviewOpen = ref(false)
/** Zählt die Versuche in der Vorschau, damit jeder mit leeren Antworten beginnt. */
const previewAttempt = ref(0)
const dialogDiscard = ref<typeof DialogConfirm>()
const messages = ref<HTMLElement>()
/** Entwürfe der übrigen Typen, damit ein versehentlicher Wechsel nichts verwirft. */
const configurations: Partial<Record<QuestionEditorType, unknown>> = {}

const prepared = computed(() => prepareQuestion(question.value, type.value, props.inputQuestion))
const errors = computed(() => validateQuestion(prepared.value, type.value))
const serialized = computed(() => JSON.stringify(prepared.value))
const savedState = ref(serialized.value)
const isDirty = computed(() => serialized.value !== savedState.value)

const previewQuestion = computed(() => ({
  question: { ...prepared.value, id: 'preview', text: prepared.value.text || 'Aufgabentext' },
  targetCompetency: { id: 'preview', name: 'Vorschau' }
}))

function resetPreview() {
  previewResult.value = null
  previewAttempt.value += 1
}

function openPreview() {
  resetPreview()
  isPreviewOpen.value = true
}

function changeType(next?: QuestionEditorType) {
  if (!next || next === type.value) return
  const current = question.value.questionConfiguration
  configurations[type.value] = current
  const isChoiceLike = (value: QuestionEditorType) => value === 'Choice' || value === 'Matrix'
  let configuration = configurations[next] ?? createConfiguration(next)
  if (isChoiceLike(type.value) && isChoiceLike(next)) {
    // Bereits geschriebene Antworten in die andere Darstellung mitnehmen.
    const target = configuration as Choice
    const columnIds = new Set(target.answerColumns.map((column) => column.id))
    configuration = {
      ...target,
      optionRows: clone((current as Choice).optionRows).map((row) => ({
        ...row,
        correctAnswers: row.correctAnswers.filter((id) => columnIds.has(id))
      }))
    }
  }
  question.value = {
    ...question.value,
    questionType:
      next === 'FillInTheBlanks'
        ? QuestionType.FillInTheBlanks
        : next === 'Matching'
          ? QuestionType.Matching
          : QuestionType.Choice,
    questionConfiguration: configuration
  }
  type.value = next
  previewResult.value = null
}

function handleUpdate(updated: Question) {
  previewResult.value = null
  question.value = {
    ...question.value,
    questionConfiguration: updated.questionConfiguration
  }
}

async function startNext() {
  const { competencyIds, difficulty } = question.value
  for (const key of Object.keys(configurations)) {
    delete configurations[key as QuestionEditorType]
  }
  question.value = {
    ...createQuestionDraft(competencyIds),
    difficulty,
    questionType: question.value.questionType,
    questionConfiguration: createConfiguration(type.value)
  }
  editorKey.value += 1
  wasSubmitted.value = false
  previewResult.value = null
  savedState.value = serialized.value
  await nextTick()
  const field = document.getElementById(
    type.value === 'FillInTheBlanks' ? 'gap-text' : 'question-text'
  )
  field?.focus()
  field?.scrollIntoView({ block: 'center' })
}

async function submit(createNext = false) {
  wasSubmitted.value = true
  saveError.value = ''
  if (isSaving.value) return
  if (errors.value.length > 0) return showMessages()
  isSaving.value = true
  try {
    const { data } = props.isNew
      ? await questionService.createQuestion(prepared.value)
      : await questionService.updateQuestion(prepared.value)
    savedState.value = serialized.value
    if (createNext) await startNext()
    emit('update', data, createNext)
  } catch (error) {
    console.error('Aufgabe konnte nicht gespeichert werden.', error)
    saveError.value = `Die Aufgabe konnte nicht gespeichert werden: ${apiErrorMessage(error)}`
    void showMessages()
  } finally {
    isSaving.value = false
  }
}

/** „Speichern“ ist immer erreichbar; was fehlt, muss deshalb ins Bild rücken. */
async function showMessages() {
  await nextTick()
  messages.value?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

async function confirmDiscard(): Promise<boolean> {
  if (!isDirty.value) return true
  return dialogDiscard.value?.openDialog(
    'Änderungen verwerfen?',
    'Diese Aufgabe ist noch nicht gespeichert.',
    'Verwerfen'
  )
}

defineExpose({ confirmDiscard, isDirty })
</script>

<template>
  <v-card flat border rounded="lg" class="editor">
    <DialogConfirm ref="dialogDiscard" />
    <div class="editor__body">
        <h2 class="text-h5 font-weight-bold mb-4">
          {{ isNew ? 'Aufgabe erstellen' : 'Aufgabe bearbeiten' }}
        </h2>

        <v-form @submit.prevent="submit()">
          <template v-if="isNew">
            <div id="question-type" class="text-subtitle-2 mb-2">Wie soll geantwortet werden?</div>
            <v-chip-group
              :model-value="type"
              mandatory
              column
              color="primary"
              aria-labelledby="question-type"
              class="mb-4"
              @update:model-value="changeType"
            >
              <v-chip
                v-for="option in typeOptions"
                :key="option.value"
                :value="option.value"
                :prepend-icon="option.icon"
                variant="outlined"
                size="large"
              >
                {{ option.title }}
              </v-chip>
            </v-chip-group>
          </template>

          <v-textarea
            v-if="type !== 'FillInTheBlanks'"
            id="question-text"
            v-model="question.text"
            label="Aufgabentext"
            variant="outlined"
            auto-grow
            rows="2"
            :counter="MAX_QUESTION_TEXT"
            :maxlength="MAX_QUESTION_TEXT"
            :autofocus="isNew"
            class="mb-2"
          />

          <EditChoiceQuestion
            v-if="type === 'Choice'"
            :key="`choice-${editorKey}`"
            :question="question"
            @update="handleUpdate"
          />
          <EditMatrixQuestion
            v-else-if="type === 'Matrix'"
            :key="`matrix-${editorKey}`"
            :question="question"
            @update="handleUpdate"
          />
          <EditFillInTheBlanks
            v-else-if="type === 'FillInTheBlanks'"
            :key="`gaps-${editorKey}`"
            :question="question"
            @update="handleUpdate"
          />
          <EditMatchingQuestion
            v-else
            :key="`matching-${editorKey}`"
            :question="question"
            @update="handleUpdate"
          />

          <v-divider class="my-6" />

          <QuestionCompetencies
            :competency-ids="question.competencyIds"
            :course-id="courseId"
            @update-competency-ids="question.competencyIds = $event"
          />

          <div id="question-difficulty" class="text-subtitle-2 mt-2">Schwierigkeit</div>
          <v-slider
            v-model="question.difficulty"
            :ticks="difficultyTicks"
            show-ticks="always"
            tick-size="4"
            color="primary"
            min="0"
            max="1"
            step="0.1"
            aria-labelledby="question-difficulty"
            class="px-3"
          />

          <div ref="messages" />
          <v-alert
            v-if="wasSubmitted && errors.length"
            type="warning"
            variant="tonal"
            title="Es fehlt noch etwas"
            class="mt-6"
          >
            <ul class="pl-4 text-high-emphasis">
              <li v-for="error in errors" :key="error">{{ error }}</li>
            </ul>
          </v-alert>
          <v-alert v-if="saveError" type="error" variant="tonal" class="mt-6">
            {{ saveError }}
          </v-alert>

          <div class="editor__actions d-flex flex-wrap align-center ga-3 mt-6">
            <v-btn
              v-if="allowNext"
              color="primary"
              :loading="isSaving"
              append-icon="mdi-arrow-right"
              @click="submit(true)"
            >
              Speichern und nächste
            </v-btn>
            <v-btn
              type="submit"
              color="primary"
              :variant="allowNext ? 'tonal' : 'flat'"
              :loading="isSaving"
            >
              {{ allowNext ? 'Speichern und schließen' : 'Speichern' }}
            </v-btn>
            <v-btn variant="text" :disabled="isSaving" @click="emit('cancel')">Abbrechen</v-btn>
            <v-spacer />
            <v-btn
              variant="outlined"
              color="primary"
              prepend-icon="mdi-eye-outline"
              @click="openPreview"
            >
              Vorschau
            </v-btn>
          </div>
        </v-form>
    </div>

    <v-dialog v-model="isPreviewOpen" max-width="760" scrollable>
      <v-card rounded="lg">
        <v-card-title class="d-flex align-center pl-6 pt-4">
          Vorschau
          <v-spacer />
          <v-btn
            icon="mdi-close"
            variant="text"
            aria-label="Vorschau schließen"
            @click="isPreviewOpen = false"
          />
        </v-card-title>
        <v-card-text class="px-0 pt-0">
          <QuestionInteraction
            :key="previewAttempt"
            preview
            :current-question="previewQuestion as any"
            @submit-answer="previewResult = $event.isCorrect"
          />
          <v-alert
            v-if="previewResult !== null"
            :type="previewResult ? 'success' : 'info'"
            variant="tonal"
            class="mx-6"
          >
            {{
              previewResult
                ? 'Diese Antwort wird als richtig gewertet.'
                : 'Diese Antwort wird nicht als vollständig richtig gewertet.'
            }}
            <template #append>
              <v-btn variant="text" size="small" @click="resetPreview">Nochmal</v-btn>
            </template>
          </v-alert>
        </v-card-text>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<style scoped>
/* Mit abgeschnittenem Überlauf bliebe die Aktionsleiste nicht am unteren Rand stehen. */
.editor {
  overflow: visible;
}

.editor__body {
  padding: 24px 24px 0;
}

.editor__actions {
  position: sticky;
  bottom: 0;
  z-index: 2;
  margin: 0 -24px;
  padding: 14px 24px;
  background: rgb(var(--v-theme-surface));
  border-top: 1px solid rgb(var(--v-theme-app-border));
  border-radius: 0 0 8px 8px;
}
</style>
