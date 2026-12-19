<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type Question from '@/model/Question'
import type { Competency, Question as DomainQuestion } from '@/model/types'
import { courseMocks, getCourseById } from '@/composables/course.mock'
import { getDifficultyLabel, getQuestionTypeMeta } from '@/composables/questionTypeMeta'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'
import { apiErrorMessage } from '@/services/apiErrorMessage'
import questionService from '@/services/question.service'
import competencyService from '@/services/competency.service'
import DialogEditQuestion from '@/dialog/DialogEditQuestion.vue'
import DialogEditCompetency from '@/dialog/DialogEditCompetency.vue'
import DialogConfirm from '@/dialog/DialogConfirm.vue'

/** Alle Aufgaben und Kompetenzen über alle Kurse hinweg, auch die ohne Kurs. */
const dialogEditQuestion = ref<typeof DialogEditQuestion>()
const dialogEditCompetency = ref<typeof DialogEditCompetency>()
const dialogConfirm = ref<typeof DialogConfirm>()
const questions = ref<Question[]>([])
const competencies = ref<Competency[]>([])
const isLoading = ref(true)
const loadError = ref(false)
const tab = ref<'questions' | 'competencies'>('questions')
const search = ref('')
const snackbar = ref({ visible: false, text: '', color: undefined as string | undefined })

const showMessage = (text: string, color?: string) => {
  snackbar.value = { visible: true, text, color }
}

const questionHeaders = [
  { title: 'Aufgabe', key: 'text' },
  { title: 'Kompetenz', key: 'competencies' },
  { title: 'Typ', key: 'type', width: 150 },
  { title: 'Schwierigkeit', key: 'difficulty', width: 130 },
  { title: '', key: 'actions', sortable: false, width: 100 }
]
const competencyHeaders = [
  { title: 'Kompetenz', key: 'name' },
  { title: 'Gehört zu', key: 'parent' },
  { title: 'Kurs', key: 'courses' },
  { title: '', key: 'actions', sortable: false, width: 100 }
]

const competencyNames = computed(
  () => new Map(competencies.value.map((competency) => [competency.id, competency.name]))
)
const questionRows = computed(() =>
  questions.value.map((question) => ({
    id: question.id,
    question,
    text: question.text ?? '',
    competencies: getQuestionCompetencyIds(question as DomainQuestion)
      .map((id) => competencyNames.value.get(id) ?? 'Unbekannt')
      .join(', '),
    type: getQuestionTypeMeta(question).label,
    icon: getQuestionTypeMeta(question).icon,
    difficulty: question.difficulty
  }))
)
const competencyRows = computed(() =>
  competencies.value.map((competency) => ({
    id: competency.id,
    competency,
    name: competency.name,
    parent: competency.parentId ? (competencyNames.value.get(competency.parentId) ?? '') : '',
    courses: (competency.courseIds ?? []).map((id) => getCourseById(id)?.name ?? id).join(', ')
  }))
)

async function load() {
  isLoading.value = true
  loadError.value = false
  try {
    const [questionResponse, competencyResponse] = await Promise.all([
      questionService.getAllQuestions(),
      competencyService.getAllCompetencies()
    ])
    questions.value = questionResponse.data
    competencies.value = competencyResponse.data
  } catch (error) {
    console.error('Aufgabenpool konnte nicht geladen werden.', error)
    loadError.value = true
  } finally {
    isLoading.value = false
  }
}

async function run(action: () => Promise<unknown>, success: string, failure: string) {
  try {
    await action()
    showMessage(success)
  } catch (error) {
    console.error(failure, error)
    showMessage(`${failure} ${apiErrorMessage(error)}`, 'error')
  }
  await load()
}

async function editQuestion(question?: Question) {
  if (!(await dialogEditQuestion.value?.openDialog(question))) return
  showMessage('Aufgabe gespeichert.')
  await load()
}

async function editCompetency(competency?: Competency) {
  if (!(await dialogEditCompetency.value?.openDialog(competency))) return
  showMessage('Kompetenz gespeichert.')
  await load()
}

async function deleteQuestion(question: Question) {
  const confirmed = await dialogConfirm.value?.openDialog(
    'Aufgabe endgültig löschen?',
    `„${question.text}“ wird überall gelöscht. Das lässt sich nicht rückgängig machen.`,
    'Löschen'
  )
  if (!confirmed || !question.id) return
  const id = question.id
  await run(
    () => questionService.deleteQuestion(id),
    'Aufgabe gelöscht.',
    'Die Aufgabe konnte nicht gelöscht werden.'
  )
}

async function deleteCompetency(competency: Competency) {
  const confirmed = await dialogConfirm.value?.openDialog(
    'Kompetenz endgültig löschen?',
    `„${competency.name}“ wird überall gelöscht. Das geht nur, wenn keine Aufgaben oder anderen Kompetenzen mehr daran hängen.`,
    'Löschen'
  )
  if (!confirmed) return
  await run(
    () => competencyService.deleteCompetency(competency.id),
    'Kompetenz gelöscht.',
    'Die Kompetenz konnte nicht gelöscht werden.'
  )
}

async function addToCourse(competency: Competency, courseId: string, courseName: string) {
  await run(
    () =>
      competencyService.updateCompetency(competency.id, {
        courseIds: [...(competency.courseIds ?? []), courseId]
      }),
    `„${competency.name}“ gehört jetzt zu „${courseName}“.`,
    'Die Kompetenz konnte nicht hinzugefügt werden.'
  )
}

onMounted(load)
</script>

<template>
  <v-container class="page py-8">
    <DialogEditQuestion ref="dialogEditQuestion" />
    <DialogEditCompetency ref="dialogEditCompetency" />
    <DialogConfirm ref="dialogConfirm" />
    <v-snackbar v-model="snackbar.visible" :color="snackbar.color" :timeout="5000">
      {{ snackbar.text }}
      <template #actions>
        <v-btn variant="text" @click="snackbar.visible = false">Schließen</v-btn>
      </template>
    </v-snackbar>

    <div class="d-flex align-start flex-wrap ga-3 mb-4">
      <div class="flex-grow-1">
        <h1 class="text-h4 font-weight-bold mb-1">Aufgabenpool</h1>
        <p class="text-body-1 text-medium-emphasis mb-0">
          Alle Aufgaben und Kompetenzen aus allen Kursen. Kurse werden unter „Meine Kurse“ aufgebaut.
        </p>
      </div>
    </div>

    <v-alert v-if="loadError" type="error" variant="tonal" class="mb-4">
      Der Aufgabenpool konnte nicht geladen werden.
      <template #append>
        <v-btn variant="text" @click="load">Erneut laden</v-btn>
      </template>
    </v-alert>

    <v-tabs v-model="tab" color="primary" class="mb-4">
      <v-tab value="questions">Aufgaben ({{ questions.length }})</v-tab>
      <v-tab value="competencies">Kompetenzen ({{ competencies.length }})</v-tab>
    </v-tabs>

    <div class="d-flex align-center flex-wrap ga-3 mb-4">
      <v-text-field
        v-model="search"
        :label="tab === 'questions' ? 'Aufgabe oder Kompetenz suchen' : 'Kompetenz suchen'"
        prepend-inner-icon="mdi-magnify"
        variant="outlined"
        density="compact"
        hide-details
        clearable
        class="search"
      />
      <v-spacer />
      <v-btn
        color="primary"
        prepend-icon="mdi-plus"
        @click="tab === 'questions' ? editQuestion() : editCompetency()"
      >
        {{ tab === 'questions' ? 'Neue Aufgabe' : 'Neue Kompetenz' }}
      </v-btn>
    </div>

    <v-data-table
      v-if="tab === 'questions'"
      :headers="questionHeaders"
      :items="questionRows"
      :search="search ?? ''"
      :filter-keys="['text', 'competencies', 'type']"
      :loading="isLoading"
      :items-per-page="10"
      items-per-page-text="Aufgaben pro Seite"
      no-data-text="Keine Aufgaben gefunden."
      class="table border rounded-lg"
    >
      <!-- eslint-disable-next-line vue/valid-v-slot -->
      <template #item.type="{ item }">
        <span class="text-no-wrap">
          <v-icon :icon="item.icon" size="18" class="mr-1" />{{ item.type }}
        </span>
      </template>
      <!-- eslint-disable-next-line vue/valid-v-slot -->
      <template #item.difficulty="{ item }">{{ getDifficultyLabel(item.difficulty) }}</template>
      <!-- eslint-disable-next-line vue/valid-v-slot -->
      <template #item.actions="{ item }">
        <div class="d-flex justify-end">
          <v-btn
            icon="mdi-pencil-outline"
            variant="text"
            size="small"
            title="Bearbeiten"
            aria-label="Aufgabe bearbeiten"
            @click="editQuestion(item.question)"
          />
          <v-btn
            icon="mdi-delete-outline"
            variant="text"
            size="small"
            color="error"
            title="Löschen"
            aria-label="Aufgabe löschen"
            @click="deleteQuestion(item.question)"
          />
        </div>
      </template>
    </v-data-table>

    <v-data-table
      v-else
      :headers="competencyHeaders"
      :items="competencyRows"
      :search="search ?? ''"
      :filter-keys="['name', 'parent', 'courses']"
      :loading="isLoading"
      :items-per-page="10"
      items-per-page-text="Kompetenzen pro Seite"
      no-data-text="Keine Kompetenzen gefunden."
      class="table border rounded-lg"
    >
      <!-- eslint-disable-next-line vue/valid-v-slot -->
      <template #item.courses="{ item }">
        <span v-if="item.courses">{{ item.courses }}</span>
        <v-menu v-else>
          <template #activator="{ props: menuProps }">
            <v-btn v-bind="menuProps" size="small" variant="tonal" color="primary">
              Zu Kurs hinzufügen
            </v-btn>
          </template>
          <v-list>
            <v-list-item
              v-for="course in courseMocks"
              :key="course.id"
              :title="course.name"
              @click="addToCourse(item.competency, String(course.id), course.name)"
            />
          </v-list>
        </v-menu>
      </template>
      <!-- eslint-disable-next-line vue/valid-v-slot -->
      <template #item.actions="{ item }">
        <div class="d-flex justify-end">
          <v-btn
            icon="mdi-pencil-outline"
            variant="text"
            size="small"
            title="Bearbeiten"
            aria-label="Kompetenz bearbeiten"
            @click="editCompetency(item.competency)"
          />
          <v-btn
            icon="mdi-delete-outline"
            variant="text"
            size="small"
            color="error"
            title="Löschen"
            aria-label="Kompetenz löschen"
            @click="deleteCompetency(item.competency)"
          />
        </div>
      </template>
    </v-data-table>
  </v-container>
</template>

<style scoped>
.page {
  max-width: 1200px;
}

.search {
  flex: 1 1 260px;
  max-width: 420px;
}

.table :deep(td) {
  padding-block: 10px !important;
}
</style>
