<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import CourseTour from '@/components/course/CourseTour.vue'
import { getCourseById } from '@/composables/course.mock'
import { useAuthStore } from '@/stores/authStore'
import { useCourseContentStore } from '@/stores/courseContentStore'

/**
 * Gemeinsamer Rahmen eines Kurses. Lehrende wechseln zwischen „Inhalte“ und
 * „Einstellungen“, für Lernende gibt es genau eine Kursseite.
 */
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const content = useCourseContentStore()

const courseId = computed(() => String(route.params.courseId))
const course = computed(() => getCourseById(courseId.value))
const courseName = computed(() => course.value?.name ?? `Kurs ${courseId.value}`)

// In einer laufenden Übung zählt nur die aktuelle Aufgabe.
const isInSession = computed(() => route.name === 'studySession')
const isLearnerPreview = computed(
  () => authStore.canEdit && (route.name === 'studyCourse' || isInSession.value)
)
// Beim Schreiben einer Aufgabe soll nichts ablenken.
const isEditor = computed(() => route.name === 'questionCreate' || route.name === 'questionEdit')
const showTeacherHeader = computed(
  () => authStore.canEdit && !isLearnerPreview.value && !isEditor.value
)

const TOUR_KEY = 'aqc.tourSeen'
const showTour = ref(false)
const offerTour = ref(readTourOffer())

function readTourOffer(): boolean {
  try {
    return !localStorage.getItem(TOUR_KEY)
  } catch {
    return false
  }
}

function dismissTour() {
  offerTour.value = false
  try {
    localStorage.setItem(TOUR_KEY, '1')
  } catch {
    // Ohne Speicher erscheint das Angebot beim nächsten Besuch erneut.
  }
}

async function startTour() {
  dismissTour()
  await router.push({ name: 'courseQuestions', params: { courseId: courseId.value } })
  await content.load(courseId.value)
  await nextTick()
  showTour.value = true
}

watch(
  [courseId, () => authStore.canEdit],
  ([id, canEdit]) => {
    if (!canEdit) return
    void content.load(id)
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <v-container class="course-frame pt-4 pb-0">
      <template v-if="showTeacherHeader">
        <div class="d-flex align-center flex-wrap ga-2">
          <h1 class="text-h5 font-weight-bold flex-grow-1">{{ courseName }}</h1>
          <v-btn variant="text" prepend-icon="mdi-help-circle-outline" @click="startTour">
            Einführung
          </v-btn>
          <v-btn
            :to="{ name: 'studyCourse', params: { courseId } }"
            :active="false"
            variant="tonal"
            color="primary"
            prepend-icon="mdi-eye-outline"
            data-tour="preview"
          >
            Vorschau
          </v-btn>
        </div>
        <v-tabs color="primary" class="mt-1" data-tour="tabs">
          <v-tab :to="{ name: 'courseQuestions', params: { courseId } }">Inhalte</v-tab>
          <v-tab :to="{ name: 'courseSettings', params: { courseId } }">Einstellungen</v-tab>
        </v-tabs>
        <v-alert v-if="offerTour" color="primary" variant="tonal" density="compact" class="mt-4">
          Neu hier? Die Einführung erklärt in einer Minute, wie ein Kurs aufgebaut wird.
          <template #append>
            <div class="d-flex ga-1">
              <v-btn size="small" variant="text" @click="dismissTour">Nein danke</v-btn>
              <v-btn size="small" variant="flat" color="primary" @click="startTour">Zeigen</v-btn>
            </div>
          </template>
        </v-alert>
      </template>

      <v-alert v-else-if="isLearnerPreview && !isInSession" type="info" variant="tonal">
        Vorschau: So sieht der Kurs für Lernende aus. Übungen hier zählen nur für den eigenen Lernstand.
        <template #append>
          <v-btn
            :to="{ name: 'courseQuestions', params: { courseId } }"
            :active="false"
            variant="flat"
            color="primary"
          >
            Zurück zum Bearbeiten
          </v-btn>
        </template>
      </v-alert>
    </v-container>

    <RouterView />
    <CourseTour v-if="showTour" @close="showTour = false" />

    <v-snackbar v-model="content.message.visible" :color="content.message.color" :timeout="5000">
      {{ content.message.text }}
      <template #actions>
        <v-btn variant="text" @click="content.message.visible = false">Schließen</v-btn>
      </template>
    </v-snackbar>
  </div>
</template>

<style scoped>
.course-frame {
  max-width: 1200px;
}
</style>
