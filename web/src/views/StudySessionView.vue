<template>
  <v-container class="page py-6">
    <div class="d-flex align-center flex-wrap ga-4 mb-4">
      <v-btn
        variant="text"
        :prepend-icon="isRunning ? 'mdi-pause' : 'mdi-arrow-left'"
        class="ml-n2"
        :loading="isReturning"
        :disabled="isLoading || isSubmitting || hasSubmissionError"
        @click="returnToCourse"
      >
        {{ isRunning ? 'Pausieren' : 'Zurück zum Kurs' }}
      </v-btn>
      <template v-if="taskNumber">
        <v-progress-linear
          :model-value="store.sessionProgress"
          color="primary"
          bg-color="app-border-strong"
          bg-opacity="1"
          rounded
          height="8"
          class="progress"
          aria-label="Fortschritt dieser Übung"
        />
        <span class="text-body-2 text-no-wrap">
          Aufgabe {{ taskNumber }} von höchstens {{ maximumTasks }}
        </span>
      </template>
    </div>

    <v-alert v-if="actionError" type="error" variant="tonal" class="mb-4">
      {{ actionError }}
    </v-alert>
    <v-alert v-else-if="hasSubmissionError" type="error" variant="tonal" class="mb-4">
      Die letzte Antwort konnte nicht vollständig gespeichert werden. Vor dem Fortfahren bitte
      die gespeicherte Übung neu laden.
    </v-alert>
    <v-alert v-if="startError" type="error" variant="tonal" class="mb-4">{{ startError }}</v-alert>
    <v-alert v-if="loadError" type="error" variant="tonal">
      {{ loadError }}
    </v-alert>

    <div v-else-if="isLoading" class="d-flex justify-center py-16">
      <v-progress-circular indeterminate color="primary" size="48" />
    </div>

    <div v-else-if="hasSubmissionError" class="text-center py-6">
      <v-btn color="primary" :loading="isReloading" @click="reloadSession">
        Gespeicherte Übung neu laden
      </v-btn>
    </div>

    <StudyAnswerFeedback
      v-else-if="answerFeedback"
      :key="answerFeedback.questionId + store.historyCount"
      :feedback="answerFeedback"
      :is-session-complete="store.isComplete || !store.currentQuestion"
      @continue="continueAfterFeedback"
    />

    <QuestionInteraction
      v-else-if="store.currentQuestion && !store.isComplete"
      :current-question="store.currentQuestion"
      :submitting="isSubmitting"
      @submit-answer="submitSessionAnswer"
    />

    <StudyNoQuestions
      v-else-if="store.session && !store.currentQuestion && !store.isComplete"
      @back="returnToCourse"
    />

    <StudySessionResults
      v-else-if="store.session"
      :competencies="store.competencies"
      :history="store.session.history"
      :completion-message="store.completionMessage"
      :is-starting="isStarting"
      @again="startExercise(courseId)"
      @back="returnToCourse"
    />
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import StudyAnswerFeedback from '@/components/StudyAnswerFeedback.vue'
import QuestionInteraction from '@/components/QuestionInteraction.vue'
import StudyNoQuestions from '@/components/StudyNoQuestions.vue'
import StudySessionResults from '@/components/StudySessionResults.vue'
import { useStartExercise } from '@/composables/useStartExercise'
import { useStudyAnswer } from '@/composables/useStudyAnswer'

const route = useRoute()
const router = useRouter()
const { store, answerFeedback, submitAnswer, continueAfterFeedback } = useStudyAnswer()
const { isStarting, startError, startExercise } = useStartExercise()
const isLoading = ref(false)
const loadError = ref<string | null>(null)
const actionError = ref<string | null>(null)
const isReturning = ref(false)
const isSubmitting = ref(false)
const submissionFailed = ref(false)
const hasSubmissionError = computed(() => submissionFailed.value || store.needsRecovery)
const isReloading = ref(false)

const courseId = String(route.params.courseId)
// Nach „Noch eine Übung“ wechselt nur die Adresse, die Ansicht bleibt bestehen.
const sessionId = computed(() => String(route.params.sessionId))

const isRunning = computed(() => Boolean(store.session) && !store.isComplete)
const maximumTasks = computed(
  () => store.session?.algorithm.configuration.session.maxQuestionsPerSession
)
/** Während der Auflösung zählt noch die gerade beantwortete Aufgabe. */
const taskNumber = computed(() => {
  if (answerFeedback.value) return store.historyCount
  return isRunning.value && store.currentQuestion ? store.historyCount + 1 : null
})

// Jede Aufgabe und jede Auflösung beginnt oben, auch nach langen Aufgaben.
watch([answerFeedback, () => store.currentQuestion?.question.id], () => window.scrollTo(0, 0))

onMounted(async () => {
  if (store.session?.id === sessionId.value) {
    if (store.session.courseId !== courseId) {
      setInvalidSessionError()
    }
    return
  }

  isLoading.value = true
  try {
    const resumed = await store.resumeSession(sessionId.value)
    if (!resumed && store.studyContentLoadError) {
      loadError.value = store.studyContentLoadError
    } else if (!resumed || store.session?.courseId !== courseId) {
      setInvalidSessionError()
    }
  } catch (error) {
    console.error('Lernsitzung konnte nicht geladen werden.', error)
    loadError.value = store.studyContentLoadError ?? 'Die Übung konnte nicht geladen werden.'
  } finally {
    isLoading.value = false
  }
})

function setInvalidSessionError() {
  store.resetSession()
  loadError.value = 'Die Übung wurde nicht gefunden oder gehört nicht zu diesem Kurs.'
}

onBeforeRouteLeave(() =>
  !isSubmitting.value && !isLoading.value && !isReloading.value && !store.isSavingAnswer
)

async function submitSessionAnswer(answer: Parameters<typeof submitAnswer>[0]) {
  if (isSubmitting.value || isReturning.value || hasSubmissionError.value) return
  isSubmitting.value = true
  actionError.value = null
  try {
    await submitAnswer(answer)
  } catch (error) {
    console.error('Antwort konnte nicht gespeichert werden.', error)
    submissionFailed.value = true
    actionError.value =
      'Die Antwort konnte nicht vollständig gespeichert werden. Vor dem Fortfahren bitte die Übung neu laden.'
  } finally {
    isSubmitting.value = false
  }
}

async function reloadSession() {
  if (isReloading.value) return
  isReloading.value = true
  try {
    if (!(await store.resumeSession(sessionId.value))) {
      throw new Error('Die gespeicherte Übung konnte nicht geladen werden.')
    }
    continueAfterFeedback()
    submissionFailed.value = false
    actionError.value = null
  } catch (error) {
    console.error('Gespeicherte Lernsitzung konnte nicht neu geladen werden.', error)
    actionError.value =
      store.studyContentLoadError ??
      'Die gespeicherte Übung konnte nicht geladen werden. Bitte erneut versuchen.'
  } finally {
    isReloading.value = false
  }
}

async function returnToCourse() {
  if (isReturning.value || isSubmitting.value || isLoading.value || hasSubmissionError.value) return
  isReturning.value = true
  actionError.value = null
  try {
    if (store.session) {
      await store.pauseSession()
    }
    await router.push({ name: 'studyCourse', params: { courseId } })
  } catch (error) {
    console.error('Lernsitzung konnte nicht verlassen werden.', error)
    actionError.value =
      'Die Übung konnte nicht gespeichert oder verlassen werden. Bitte erneut versuchen.'
  } finally {
    isReturning.value = false
  }
}
</script>

<style scoped>
.page {
  max-width: 900px;
}

.progress {
  flex: 1 1 160px;
  width: auto;
}
</style>
