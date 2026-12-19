<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { courseMocks } from '@/composables/course.mock'
import { buildCourseOutline, summarizeOutline } from '@/composables/courseOutline'
import LearningStatusBar from '@/components/LearningStatusBar.vue'
import {
  getCourseStatusCounts,
  getLatestCourseSession,
  getOpenCourseSession,
  type LearningStatusCounts
} from '@/composables/studyProgress'
import { useStartExercise } from '@/composables/useStartExercise'
import studyContentService from '@/services/studyContent.service'
import { useAuthStore } from '@/stores/authStore'
import { useStudySessionStore } from '@/stores/studySessionStore'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const studySessionStore = useStudySessionStore()
const canEdit = computed(() => authStore.canEdit)
const { isStarting, startError, startExercise } = useStartExercise()

// Es gibt noch kein Kurs-Backend; siehe course.mock.ts.
const courses = courseMocks
const isLoading = ref(true)
const loadError = ref(false)
const sizeByCourse = ref<Record<number, string>>({})
const progressByCourse = ref<
  Record<number, { counts: LearningStatusCounts; practised: number; isOpen: boolean }>
>({})
const isNewLearner = computed(
  () =>
    !isLoading.value &&
    !loadError.value &&
    Object.values(progressByCourse.value).every((course) => course.practised === 0)
)

const learnerSteps = [
  {
    icon: 'mdi-pencil-outline',
    title: 'Aufgaben lösen',
    text: 'Sie passen sich Schritt für Schritt dem Können an.'
  },
  {
    icon: 'mdi-check-circle-outline',
    title: 'Sofort sehen, was stimmt',
    text: 'Nach jeder Antwort folgt die Auflösung.'
  },
  {
    icon: 'mdi-chart-line',
    title: 'Erkennen, was noch fehlt',
    text: 'Der Lernstand zeigt, was schon sicher ist und was noch Übung braucht.'
  }
]

async function loadTeacherCourse(courseId: number) {
  const { competencies, questions } = await studyContentService.getCompetencyGraphContent(
    String(courseId)
  )
  const { competencyCount, questionCount } = summarizeOutline(
    buildCourseOutline(competencies, questions),
    questions
  )
  sizeByCourse.value[courseId] = `${competencyCount} Kompetenzen, ${questionCount} Aufgaben`
}

async function loadLearnerCourse(courseId: number) {
  const { competencies, questions } = await studyContentService.getStudyContent(String(courseId))
  const sessions = studySessionStore.savedSessions
  const latest = getLatestCourseSession(sessions, String(courseId))
  const counts = getCourseStatusCounts(latest, competencies, questions)
  progressByCourse.value[courseId] = {
    counts,
    practised: counts.total - counts.open,
    isOpen: Boolean(getOpenCourseSession(sessions, String(courseId))?.history.length)
  }
}

async function load() {
  isLoading.value = true
  loadError.value = false
  try {
    if (!canEdit.value && !(await studySessionStore.loadSavedSessions())) {
      loadError.value = true
      return
    }
    await Promise.all(
      courses.map((course) =>
        canEdit.value ? loadTeacherCourse(course.id) : loadLearnerCourse(course.id)
      )
    )
  } catch (error) {
    console.error('Kurse konnten nicht geladen werden.', error)
    loadError.value = true
  } finally {
    isLoading.value = false
  }
}

onMounted(load)
</script>

<template>
  <v-container class="page py-8">
    <v-alert
      v-if="route.query.forbidden"
      type="warning"
      variant="tonal"
      class="mb-6"
      closable
      @click:close="router.replace({ name: 'home' })"
    >
      Dieser Bereich ist nur für Lehrende zugänglich. Deshalb erscheint hier die Startseite.
    </v-alert>
    <v-alert v-if="loadError" type="error" variant="tonal" class="mb-6">
      Die Kurse konnten nicht vollständig geladen werden.
      <template #append>
        <v-btn variant="text" @click="load">Erneut laden</v-btn>
      </template>
    </v-alert>

    <v-alert v-if="startError" type="error" variant="tonal" class="mb-6">{{ startError }}</v-alert>

    <h1 class="text-h4 font-weight-bold mb-1">Meine Kurse</h1>
    <p class="text-body-1 text-medium-emphasis mb-6">
      {{
        canEdit
          ? 'Kurs öffnen, um Kompetenzen und Aufgaben zu bearbeiten.'
          : 'Übung starten oder den Kurs öffnen, um Inhalte und Lernstand zu sehen.'
      }}
    </p>

    <v-card v-for="course in courses" :key="course.id" border flat rounded="lg" class="mb-6">
      <v-card-text class="pa-6">
        <h2 class="text-h5 font-weight-bold">{{ course.name }}</h2>
        <p class="text-body-1 text-medium-emphasis mb-5">{{ course.description }}</p>

        <v-skeleton-loader v-if="isLoading" type="paragraph" />

        <template v-else-if="canEdit">
          <p v-if="sizeByCourse[course.id]" class="text-body-1 mb-5">
            {{ sizeByCourse[course.id] }}
          </p>
          <div class="d-flex flex-wrap ga-3">
            <v-btn
              color="primary"
              size="large"
              prepend-icon="mdi-pencil-outline"
              :to="{ name: 'courseQuestions', params: { courseId: course.id } }"
            >
              Kurs bearbeiten
            </v-btn>
            <v-btn
              variant="text"
              color="primary"
              size="large"
              prepend-icon="mdi-eye-outline"
              :to="{ name: 'studyCourse', params: { courseId: course.id } }"
            >
              Vorschau
            </v-btn>
          </div>
        </template>

        <template v-else-if="progressByCourse[course.id]">
          <div v-if="progressByCourse[course.id].practised" class="progress mb-5">
            <p class="text-body-1 mb-2">
              {{ progressByCourse[course.id].practised }} von
              {{ progressByCourse[course.id].counts.total }} Kompetenzen geübt
            </p>
            <LearningStatusBar :counts="progressByCourse[course.id].counts" />
          </div>
          <div class="d-flex flex-wrap ga-3">
            <v-btn
              v-if="progressByCourse[course.id].counts.total"
              color="primary"
              size="large"
              prepend-icon="mdi-play"
              :loading="isStarting"
              @click="startExercise(String(course.id))"
            >
              {{ progressByCourse[course.id].isOpen ? 'Weiter üben' : 'Übung starten' }}
            </v-btn>
            <v-btn
              variant="text"
              color="primary"
              size="large"
              :to="{ name: 'studyCourse', params: { courseId: course.id } }"
            >
              {{ progressByCourse[course.id].practised ? 'Kurs und Lernstand' : 'Kurs ansehen' }}
            </v-btn>
          </div>
        </template>
      </v-card-text>
    </v-card>

    <section v-if="!canEdit && isNewLearner" aria-labelledby="how-it-works" class="mt-10">
      <h2 id="how-it-works" class="text-h6 font-weight-bold mb-4">So funktioniert es</h2>
      <v-row>
        <v-col v-for="step in learnerSteps" :key="step.title" cols="12" sm="4">
          <v-icon :icon="step.icon" color="primary" size="28" class="mb-2" />
          <h3 class="text-subtitle-1 font-weight-bold">{{ step.title }}</h3>
          <p class="text-body-1 text-medium-emphasis mb-0">{{ step.text }}</p>
        </v-col>
      </v-row>
    </section>
  </v-container>
</template>

<style scoped>
.page {
  max-width: 1200px;
}

.progress {
  max-width: 560px;
}
</style>
