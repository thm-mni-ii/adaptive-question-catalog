<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { format } from 'date-fns'
import CourseLearningStatus from '@/components/course/CourseLearningStatus.vue'
import { getCourseById } from '@/composables/course.mock'
import { getLatestCourseSession, getOpenCourseSession } from '@/composables/studyProgress'
import { useStartExercise } from '@/composables/useStartExercise'
import type { Competency, Question } from '@/model/types'
import studyContentService from '@/services/studyContent.service'
import { useStudySessionStore } from '@/stores/studySessionStore'

const route = useRoute()
const store = useStudySessionStore()
const { isStarting, startError, startExercise } = useStartExercise()

const courseId = String(route.params.courseId)
// Es gibt noch keine echte Kurs-Anbindung, siehe course.mock.ts.
const course = getCourseById(courseId)
const competencies = ref<Competency[]>([])
const questions = ref<Question[]>([])
const isLoading = ref(true)
const isLoaded = ref(false)
const loadError = ref<string | null>(null)
const restartDialog = ref(false)

const openSession = computed(() => getOpenCourseSession(store.savedSessions, courseId))
const latestSession = computed(() => getLatestCourseSession(store.savedSessions, courseId))

const action = computed(() => {
  const open = openSession.value
  if (open?.history.length) {
    const maximum = open.algorithm.configuration.session.maxQuestionsPerSession
    return {
      title: 'Offene Übung',
      text: `${open.history.length} von höchstens ${maximum} Aufgaben beantwortet. Alles ist gespeichert.`,
      button: 'Weiter üben'
    }
  }
  // Eine gerade neu begonnene Übung ist noch leer, frühere Antworten zählen trotzdem.
  if (store.savedSessions.some((item) => item.courseId === courseId && item.history.length)) {
    return {
      title: 'Nächste Übung',
      text: 'Die Aufgaben richten sich nach den bisherigen Antworten.',
      button: 'Übung starten'
    }
  }
  return {
    title: 'Erste Übung',
    text: 'Die Aufgaben passen sich dem Können an. Nach jeder Antwort folgt sofort die Auflösung.',
    button: 'Übung starten'
  }
})
const hasNoQuestions = computed(() => isLoaded.value && questions.value.length === 0)

async function load() {
  isLoading.value = true
  loadError.value = null
  try {
    const [content, sessionsLoaded] = await Promise.all([
      studyContentService.getStudyContent(courseId),
      store.loadSavedSessions()
    ])
    competencies.value = content.competencies
    questions.value = content.questions
    isLoaded.value = sessionsLoaded
    if (!sessionsLoaded) loadError.value = store.studyContentLoadError
  } catch (error) {
    console.error('Kurs und Übungen konnten nicht geladen werden.', error)
    loadError.value = 'Der Kurs konnte nicht geladen werden.'
  } finally {
    isLoading.value = false
  }
}

function restart() {
  restartDialog.value = false
  void startExercise(courseId, true)
}

onMounted(load)
</script>

<template>
  <v-container class="page py-6">
    <h1 class="text-h4 font-weight-bold mb-1">{{ course?.name ?? `Kurs ${courseId}` }}</h1>
    <p class="text-body-1 text-medium-emphasis mb-5">{{ course?.description }}</p>

    <v-alert v-if="loadError" type="error" variant="tonal" class="mb-6">
      {{ loadError }}
      <template #append>
        <v-btn variant="text" @click="load">Erneut laden</v-btn>
      </template>
    </v-alert>
    <v-alert v-if="startError" type="error" variant="tonal" class="mb-6">{{ startError }}</v-alert>

    <v-skeleton-loader v-if="isLoading" type="article, list-item-two-line@4" />

    <template v-else-if="isLoaded">
      <v-card flat border rounded="lg" class="pa-6 mb-10">
        <p v-if="hasNoQuestions" class="text-body-1 mb-0">
          In diesem Kurs gibt es noch keine Aufgaben zum Üben.
        </p>
        <template v-else>
          <h2 class="text-h5 font-weight-bold mb-1">{{ action.title }}</h2>
          <p class="text-body-1 mb-5">{{ action.text }}</p>
          <div class="d-flex align-center flex-wrap ga-3">
            <v-btn
              color="primary"
              size="x-large"
              prepend-icon="mdi-play"
              :loading="isStarting"
              @click="startExercise(courseId)"
            >
              {{ action.button }}
            </v-btn>
            <v-btn
              v-if="openSession?.history.length"
              size="large"
              variant="text"
              :disabled="isStarting"
              @click="restartDialog = true"
            >
              Neu beginnen
            </v-btn>
          </div>
          <p class="text-body-2 text-medium-emphasis mt-4 mb-0">
            Pausieren ist jederzeit möglich.
            <template v-if="latestSession">
              Zuletzt geübt am {{ format(latestSession.updatedAt, 'dd.MM.yyyy, HH:mm') }} Uhr.
            </template>
          </p>
        </template>
      </v-card>

      <CourseLearningStatus
        :course-id="courseId"
        :competencies="competencies"
        :questions="questions"
        :session="latestSession"
      />
    </template>

    <v-dialog v-model="restartDialog" max-width="500">
      <v-card title="Neue Übung beginnen?" rounded="lg">
        <v-card-text>
          Die offene Übung wird beendet. Die bisherigen Antworten und der Lernstand bleiben
          erhalten.
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="restartDialog = false">Abbrechen</v-btn>
          <v-btn color="primary" variant="flat" @click="restart">Neue Übung beginnen</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<style scoped>
.page {
  max-width: 1200px;
}
</style>
