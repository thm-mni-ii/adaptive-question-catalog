<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CourseTree from '@/components/course/CourseTree.vue'
import CompetencyGraphView from '@/views/CompetencyGraphView.vue'
import DialogConfirm from '@/dialog/DialogConfirm.vue'
import DialogEditCompetency from '@/dialog/DialogEditCompetency.vue'
import DialogLinkExistingQuestion from '@/dialog/DialogLinkExistingQuestion.vue'
import { getDifficultyLabel, getQuestionTypeMeta } from '@/composables/questionTypeMeta'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'
import { useCompetencyActions } from '@/composables/useCompetencyActions'
import type { Question } from '@/model/types'
import { useCourseContentStore } from '@/stores/courseContentStore'

/**
 * Arbeitsfläche der Lehrenden: links der Aufbau des Kurses, rechts das Gewählte mit
 * seinen Aufgaben. Alles zum Inhalt eines Kurses passiert hier.
 */
const route = useRoute()
const router = useRouter()
const content = useCourseContentStore()

const courseId = computed(() => String(route.params.courseId))
const dialogConfirm = ref<typeof DialogConfirm>()
const dialogEditCompetency = ref<typeof DialogEditCompetency>()
const dialogLink = ref<typeof DialogLinkExistingQuestion>()
const { editCompetency, removeCompetency, linkQuestions, unlinkQuestion, deleteQuestion } =
  useCompetencyActions({
    confirm: dialogConfirm,
    edit: dialogEditCompetency,
    link: dialogLink
  })

const questionSearch = ref('')
const typeFilter = ref<string | null>(null)
const visibleCount = ref(20)

const showGraph = computed(() => route.query.ansicht === 'graph')

const items = computed(() => content.topics.flatMap((topic) => topic.items))
const selectedId = computed(() => {
  const id = String(route.query.kompetenz ?? '')
  if (id === 'alle' || content.competencies.some((item) => item.id === id)) return id
  // Nie mit einer leeren rechten Seite beginnen.
  return (
    items.value.find((item) => item.depth > 0)?.competency.id ??
    content.topics[0]?.competency.id ??
    'alle'
  )
})
const showAll = computed(() => selectedId.value === 'alle')
const selected = computed(() => content.competencies.find((item) => item.id === selectedId.value))
const topic = computed(() =>
  content.topics.find(
    (item) =>
      item.competency.id === selectedId.value ||
      item.items.some((child) => child.competency.id === selectedId.value)
  )
)
const isTopic = computed(
  () => !!selected.value && topic.value?.competency.id === selected.value.id
)
const childItems = computed(() =>
  items.value.filter((item) => item.depth > 0 && item.competency.parentId === selectedId.value)
)

const competencyNames = computed(
  () => new Map(content.competencies.map((competency) => [competency.id, competency.name]))
)

const questions = computed(() => {
  if (!showAll.value) {
    return items.value.find((item) => item.competency.id === selectedId.value)?.questions ?? []
  }
  const term = questionSearch.value?.trim().toLowerCase() ?? ''
  return content.questions.filter(
    (question) =>
      (!term || `${question.text} ${namesOf(question)}`.toLowerCase().includes(term)) &&
      (!typeFilter.value || getQuestionTypeMeta(question).label === typeFilter.value)
  )
})

function namesOf(question: Question): string {
  return getQuestionCompetencyIds(question)
    .map((id) => competencyNames.value.get(id) ?? 'Kompetenz aus einem anderen Kurs')
    .join(', ')
}

function select(id: string) {
  visibleCount.value = 20
  void router.replace({ query: { kompetenz: id } })
}

function openQuestion(question: Question) {
  void router.push({
    name: 'questionEdit',
    params: { courseId: courseId.value, questionId: question.id }
  })
}

const newQuestionRoute = computed(() => ({
  name: 'questionCreate',
  params: { courseId: courseId.value },
  query: selected.value ? { kompetenz: selected.value.id } : {}
}))

/** Legt im Dialog eine Kompetenz an und zeigt sie danach. */
async function addCompetency(parentId?: string) {
  const created = await editCompetency(undefined, parentId)
  if (created) select(created.id)
}

onMounted(() => content.load(courseId.value))
</script>

<template>
  <v-container class="page pt-4 pb-6">
    <DialogConfirm ref="dialogConfirm" />
    <DialogEditCompetency ref="dialogEditCompetency" />
    <DialogLinkExistingQuestion ref="dialogLink" />

    <v-alert v-if="content.loadError" type="error" variant="tonal" class="mb-4">
      {{ content.loadError }}
      <template #append>
        <v-btn variant="text" @click="content.load(courseId)">Erneut laden</v-btn>
      </template>
    </v-alert>

    <template v-if="showGraph">
      <v-btn
        variant="text"
        color="primary"
        prepend-icon="mdi-arrow-left"
        class="mb-2"
        @click="router.replace({ query: {} })"
      >
        Zurück zur Übersicht
      </v-btn>
      <CompetencyGraphView />
    </template>

    <v-skeleton-loader
      v-else-if="!content.isLoaded && !content.loadError"
      type="list-item-two-line@6"
    />

    <div v-else-if="content.isLoaded" class="workspace">
      <CourseTree
        :topics="content.topics"
        :selected-id="content.topics.length ? selectedId : undefined"
        :question-count="content.questions.length"
        class="workspace__tree"
        @select="select"
        @add="addCompetency()"
      />

      <section class="workspace__detail" data-tour="detail">
        <div v-if="!content.topics.length" class="empty">
          <v-icon icon="mdi-sprout-outline" size="48" color="primary" />
          <h2 class="text-h6 font-weight-bold mt-3 mb-1">Noch keine Kompetenzen vorhanden</h2>
          <p class="text-body-1 text-medium-emphasis mb-5">
            Eine Kompetenz beschreibt, was Lernende können sollen, zum Beispiel „Tabellen normalisieren“.
          </p>
          <v-btn
            color="primary"
            size="large"
            prepend-icon="mdi-plus"
            @click="addCompetency()"
          >
            Erste Kompetenz anlegen
          </v-btn>
        </div>

        <template v-else>
          <div class="d-flex align-start ga-2">
            <div class="flex-grow-1 heading">
              <div v-if="selected && !isTopic" class="text-body-2 text-medium-emphasis">
                {{ competencyNames.get(selected.parentId ?? '') }}
              </div>
              <h2 class="text-h5 font-weight-bold">
                {{ showAll ? 'Alle Aufgaben' : selected?.name }}
              </h2>
              <p v-if="selected?.description" class="text-body-1 text-medium-emphasis mt-1 mb-0">
                {{ selected.description }}
              </p>
            </div>
            <v-menu v-if="selected">
              <template #activator="{ props: menuProps }">
                <v-btn
                  v-bind="menuProps"
                  icon="mdi-dots-horizontal"
                  variant="text"
                  :aria-label="`Aktionen für ${selected.name}`"
                />
              </template>
              <v-list density="compact">
                <v-list-item
                  prepend-icon="mdi-pencil-outline"
                  title="Bearbeiten"
                  @click="editCompetency(selected)"
                />
                <v-list-item
                  prepend-icon="mdi-close-circle-outline"
                  title="Aus Kurs entfernen"
                  base-color="error"
                  @click="removeCompetency(selected)"
                />
              </v-list>
            </v-menu>
            <v-btn
              v-else
              variant="text"
              color="primary"
              prepend-icon="mdi-graph-outline"
              @click="router.replace({ query: { ansicht: 'graph' } })"
            >
              Als Graph
            </v-btn>
          </div>

          <div class="d-flex flex-wrap ga-2 mt-5">
            <v-btn
              color="primary"
              prepend-icon="mdi-plus"
              :to="newQuestionRoute"
              data-tour="add-question"
            >
              Neue Aufgabe
            </v-btn>
            <v-btn
              v-if="selected"
              variant="tonal"
              color="primary"
              prepend-icon="mdi-plus"
              @click="addCompetency(selected.id)"
            >
              Unterkompetenz
            </v-btn>
            <v-btn v-if="selected" variant="text" color="primary" @click="linkQuestions(selected)">
              Vorhandene Aufgaben zuordnen
            </v-btn>
          </div>

          <template v-if="childItems.length">
            <h3 class="text-subtitle-1 font-weight-bold mt-6">Unterkompetenzen</h3>
            <button
              v-for="item in childItems"
              :key="item.competency.id"
              type="button"
              class="entry"
              @click="select(item.competency.id)"
            >
              <span class="entry__text">{{ item.competency.name }}</span>
              <span class="text-body-2 text-medium-emphasis text-no-wrap">
                {{ item.questions.length }}
                {{ item.questions.length === 1 ? 'Aufgabe' : 'Aufgaben' }}
              </span>
              <v-icon icon="mdi-chevron-right" size="20" />
            </button>
          </template>

          <!-- Eine reine Obergruppe braucht keine eigene leere Aufgabenliste. -->
          <template v-if="showAll || questions.length || !childItems.length">
            <div v-if="showAll" class="d-flex flex-wrap ga-3 mt-5">
              <v-text-field
                v-model="questionSearch"
                label="Aufgabe suchen"
                prepend-inner-icon="mdi-magnify"
                variant="outlined"
                density="compact"
                hide-details
                clearable
                class="filter"
              />
              <v-select
                v-model="typeFilter"
                :items="['Multiple Choice', 'Matrix', 'Lückentext', 'Zuordnung']"
                label="Art"
                variant="outlined"
                density="compact"
                hide-details
                clearable
                class="filter"
              />
            </div>

            <h3 v-if="childItems.length" class="text-subtitle-1 font-weight-bold mt-6">
              Aufgaben
            </h3>
            <div class="mt-4">
              <div v-for="question in questions.slice(0, visibleCount)" :key="question.id" class="entry">
                <v-icon
                  :icon="getQuestionTypeMeta(question).icon"
                  size="22"
                  color="primary"
                  class="entry__icon"
                />
                <button type="button" class="entry__text" @click="openQuestion(question)">
                  {{ question.text }}
                  <span class="entry__meta">
                    {{ getQuestionTypeMeta(question).label }} ·
                    {{ getDifficultyLabel(question.difficulty) }}
                    <template v-if="showAll"> · {{ namesOf(question) }}</template>
                  </span>
                </button>
                <v-menu>
                  <template #activator="{ props: menuProps }">
                    <v-btn
                      v-bind="menuProps"
                      icon="mdi-dots-horizontal"
                      variant="text"
                      size="small"
                      aria-label="Aktionen für diese Aufgabe"
                    />
                  </template>
                  <v-list density="compact">
                    <v-list-item
                      prepend-icon="mdi-pencil-outline"
                      title="Bearbeiten"
                      @click="openQuestion(question)"
                    />
                    <v-list-item
                      v-if="selected"
                      prepend-icon="mdi-link-off"
                      title="Von dieser Kompetenz lösen"
                      @click="unlinkQuestion(question, selected)"
                    />
                    <v-list-item
                      prepend-icon="mdi-delete-outline"
                      title="Löschen"
                      base-color="error"
                      @click="deleteQuestion(question)"
                    />
                  </v-list>
                </v-menu>
              </div>
              <p v-if="!questions.length" class="text-body-1 text-medium-emphasis mb-0">
                {{
                  showAll
                    ? 'Keine Aufgaben gefunden.'
                    : 'Noch keine Aufgaben vorhanden.'
                }}
              </p>
              <v-btn
                v-if="questions.length > visibleCount"
                variant="text"
                color="primary"
                class="mt-3"
                @click="visibleCount += 20"
              >
                Weitere anzeigen ({{ questions.length - visibleCount }})
              </v-btn>
            </div>
          </template>
        </template>
      </section>
    </div>
  </v-container>
</template>

<style scoped>
.page {
  max-width: 1200px;
}

.workspace {
  display: grid;
  grid-template-columns: minmax(250px, 320px) minmax(0, 1fr);
  height: max(400px, calc(100vh - 205px));
  border: 1px solid rgb(var(--v-theme-app-border-strong));
  border-radius: 12px;
  overflow: hidden;
  background: rgb(var(--v-theme-surface));
}

.workspace__tree {
  background: rgb(var(--v-theme-app-surface-muted));
  border-right: 1px solid rgb(var(--v-theme-app-border-strong));
}

.workspace__detail {
  overflow-y: auto;
  padding: 24px;
}

.heading {
  min-width: 0;
  overflow-wrap: anywhere;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  text-align: center;
}

.entry {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 8px;
  border-bottom: 1px solid rgb(var(--v-theme-app-border));
  text-align: left;
}

.entry:hover {
  background: rgba(var(--v-theme-primary), 0.05);
}

.entry__icon {
  flex: none;
}

.entry__text {
  flex: 1 1 auto;
  min-width: 0;
  text-align: left;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.entry__meta {
  display: block;
  font-size: 0.875rem;
  color: rgb(var(--v-theme-app-text-secondary));
}

.filter {
  flex: 1 1 180px;
}

@media (max-width: 700px) {
  .workspace {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
  }

  .workspace__tree {
    max-height: 340px;
    border-right: 0;
    border-bottom: 1px solid rgb(var(--v-theme-app-border-strong));
  }
}
</style>
