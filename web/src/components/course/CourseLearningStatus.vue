<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import LearningStatusBar from '@/components/LearningStatusBar.vue'
import CompetencyGraphView from '@/views/CompetencyGraphView.vue'
import { buildCourseOutline, type OutlineItem } from '@/composables/courseOutline'
import {
  countLearningStatuses,
  getLearningStatus,
  getPracticableIds,
  LEARNING_STATUSES,
  type LearningStatus
} from '@/composables/studyProgress'
import type { Competency, Question, StudySession } from '@/model/types'
import { useCourseContentStore } from '@/stores/courseContentStore'

const props = defineProps<{
  courseId: string
  competencies: Competency[]
  questions: Question[]
  session: StudySession | null
}>()

const route = useRoute()
const router = useRouter()
const content = useCourseContentStore()

const search = ref('')
const activeStatus = ref<LearningStatus | null>(null)
const openTopics = ref<string[]>([])

const viewMode = computed({
  get: () => (route.query.ansicht === 'graph' ? 'graph' : 'list'),
  set: (value: string) =>
    void router.replace({ query: value === 'graph' ? { ansicht: 'graph' } : {} })
})

const practicableIds = computed(() => getPracticableIds(props.questions))
const nameById = computed(() => new Map(props.competencies.map((item) => [item.id, item.name])))

/** Kompetenzen ohne Aufgaben lassen sich nicht üben und haben deshalb keinen Lernstand. */
function statusOf(item: OutlineItem): LearningStatus | null {
  const state = props.session?.competencies[item.competency.id]
  if (!state?.timesAssessed && !practicableIds.value.has(item.competency.id)) return null
  return getLearningStatus(state)
}

const topics = computed(() =>
  buildCourseOutline(props.competencies, props.questions).map((topic) => {
    const items = topic.items.map((item) => {
      const status = statusOf(item)
      return {
        ...item,
        status,
        info: LEARNING_STATUSES.find((entry) => entry.value === status),
        answers: props.session?.competencies[item.competency.id]?.timesAssessed ?? 0
      }
    })
    return {
      competency: topic.competency,
      items,
      counts: countLearningStatuses(items.map((item) => item.status))
    }
  })
)

const total = computed(() =>
  countLearningStatuses(topics.value.flatMap((topic) => topic.items.map((item) => item.status)))
)
const practisedCount = computed(() => total.value.total - total.value.open)
const hasPractised = computed(() => practisedCount.value > 0)
const graphStatuses = computed(
  () =>
    new Map(
      topics.value.flatMap((topic) =>
        topic.items.flatMap(({ competency, status, answers }) =>
          status ? [[competency.id, { status, answers }] as const] : []
        )
      )
    )
)

const term = computed(() => search.value?.trim().toLowerCase() ?? '')
const visibleTopics = computed(() => {
  const matches = (name: string) => name.toLowerCase().includes(term.value)
  return topics.value
    .map((topic) => ({
      ...topic,
      items: topic.items.filter(
        (item) =>
          (!activeStatus.value || item.status === activeStatus.value) &&
          (!term.value || matches(topic.competency.name) || matches(item.competency.name))
      )
    }))
    .filter(
      (topic) =>
        topic.items.length > 0 ||
        (!activeStatus.value && (!term.value || matches(topic.competency.name)))
    )
})

watch([activeStatus, term], () => {
  openTopics.value =
    activeStatus.value || term.value
      ? visibleTopics.value.map((topic) => topic.competency.id)
      : []
})

watch(
  viewMode,
  (mode) => {
    if (mode === 'graph' && (content.courseId !== props.courseId || !content.isLoaded)) {
      void content.load(props.courseId)
    }
  },
  { immediate: true }
)

function prerequisiteText(competency: Competency): string {
  return (competency.prerequisites ?? [])
    .map(
      (item) =>
        `${nameById.value.get(item.competencyId) ?? 'Kompetenz aus einem anderen Kurs'} (ab ${Math.round(item.minimumMastery * 100)} %)`
    )
    .join(', ')
}
</script>

<template>
  <section aria-labelledby="learning-status-title">
    <div class="d-flex align-center flex-wrap ga-3 mb-4">
      <div class="flex-grow-1">
        <h2 id="learning-status-title" class="text-h5 font-weight-bold">
          {{ hasPractised ? 'Lernstand' : 'Inhalte dieses Kurses' }}
        </h2>
        <p class="text-body-1 text-medium-emphasis mb-0">
          {{
            hasPractised
              ? `${practisedCount} von ${total.total} Kompetenzen geübt`
              : 'Diese Kompetenzen kommen in den Übungen vor.'
          }}
        </p>
      </div>
      <v-btn-toggle
        v-model="viewMode"
        mandatory
        color="primary"
        variant="outlined"
        divided
        density="comfortable"
        aria-label="Darstellung"
      >
        <v-btn value="list" prepend-icon="mdi-format-list-bulleted">Liste</v-btn>
        <v-btn value="graph" prepend-icon="mdi-graph-outline">Graph</v-btn>
      </v-btn-toggle>
    </div>

    <template v-if="viewMode === 'graph'">
      <v-alert v-if="content.loadError" type="error" variant="tonal" class="mb-4">
        {{ content.loadError }}
        <template #append>
          <v-btn variant="text" @click="content.load(courseId)">Erneut laden</v-btn>
        </template>
      </v-alert>
      <CompetencyGraphView readonly :statuses="hasPractised ? graphStatuses : undefined" />
    </template>

    <template v-else>
      <template v-if="hasPractised">
        <LearningStatusBar :counts="total" class="mb-3" />
        <div class="d-flex flex-wrap ga-2 mb-2" role="group" aria-label="Nach Lernstand filtern">
          <v-chip
            :variant="activeStatus === null ? 'tonal' : 'outlined'"
            :color="activeStatus === null ? 'primary' : undefined"
            :aria-pressed="activeStatus === null"
            class="status-chip"
            @click="activeStatus = null"
          >
            Alle ({{ total.total }})
          </v-chip>
          <v-chip
            v-for="status in LEARNING_STATUSES"
            :key="status.value"
            :variant="activeStatus === status.value ? 'tonal' : 'outlined'"
            :color="activeStatus === status.value ? 'primary' : undefined"
            :aria-pressed="activeStatus === status.value"
            class="status-chip"
            @click="activeStatus = activeStatus === status.value ? null : status.value"
          >
            <span class="dot mr-2" :style="{ background: status.color }" />
            {{ status.label }} ({{ total[status.value] }})
          </v-chip>
        </div>
        <p class="text-body-2 text-medium-emphasis mb-4">
          Eine Einschätzung aus den bisherigen Antworten. „Sicher“ gibt es frühestens nach zwei
          Aufgaben zur selben Kompetenz.
        </p>
      </template>

      <v-text-field
        v-model="search"
        label="Kompetenz suchen"
        prepend-inner-icon="mdi-magnify"
        variant="outlined"
        density="compact"
        hide-details
        clearable
        class="search mb-4"
      />

      <v-expansion-panels v-model="openTopics" multiple variant="accordion" elevation="0">
        <v-expansion-panel
          v-for="topic in visibleTopics"
          :key="topic.competency.id"
          :value="topic.competency.id"
          class="topic"
        >
          <v-expansion-panel-title class="py-4">
            <div class="d-flex align-center flex-wrap ga-3 flex-grow-1 pr-4">
              <span class="topic__name text-subtitle-1 font-weight-bold">
                {{ topic.competency.name }}
              </span>
              <span v-if="!topic.counts.total" class="text-body-2 text-medium-emphasis">
                Noch keine Aufgaben
              </span>
              <template v-else-if="hasPractised">
                <span class="text-body-2 text-medium-emphasis">
                  {{ topic.counts.total - topic.counts.open }} von {{ topic.counts.total }} geübt
                </span>
                <LearningStatusBar :counts="topic.counts" :height="8" class="topic__bar" />
              </template>
              <span v-else class="text-body-2 text-medium-emphasis">
                {{ topic.counts.total }}
                {{ topic.counts.total === 1 ? 'Kompetenz' : 'Kompetenzen' }}
              </span>
            </div>
          </v-expansion-panel-title>

          <v-expansion-panel-text>
            <p v-if="topic.competency.description" class="text-body-2 text-medium-emphasis mb-2">
              {{ topic.competency.description }}
            </p>
            <div
              v-for="item in topic.items"
              :key="item.competency.id"
              class="competency d-flex align-center flex-wrap ga-2 py-3"
              :style="{ paddingLeft: `${Math.max(0, item.depth - 1) * 24}px` }"
            >
              <div class="competency__name">
                <div class="text-body-1">{{ item.competency.name }}</div>
                <div
                  v-if="item.competency.description && item.depth > 0"
                  class="text-body-2 text-medium-emphasis"
                >
                  {{ item.competency.description }}
                </div>
                <div
                  v-if="item.competency.prerequisites?.length"
                  class="text-body-2 text-medium-emphasis"
                >
                  Setzt voraus: {{ prerequisiteText(item.competency) }}
                </div>
              </div>
              <div v-if="item.info && hasPractised" class="d-flex align-center text-body-2">
                <span class="dot mr-2" :style="{ background: item.info.color }" />
                {{ item.info.label }}
                <span v-if="item.answers" class="text-medium-emphasis ml-1">
                  ({{ item.answers }} {{ item.answers === 1 ? 'Antwort' : 'Antworten' }})
                </span>
              </div>
              <span
                v-else-if="!item.info && !item.isGroup"
                class="text-body-2 text-medium-emphasis"
              >
                Noch keine Aufgaben
              </span>
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>

      <p v-if="!visibleTopics.length" class="text-body-1 text-medium-emphasis py-6">
        {{
          competencies.length
            ? 'Dazu gibt es keine Kompetenz.'
            : 'Für diesen Kurs gibt es noch keine Kompetenzen.'
        }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.status-chip {
  border-color: rgb(var(--v-theme-app-border-strong));
}

.dot {
  display: inline-block;
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.search {
  max-width: 340px;
}

.topic {
  border: 1px solid rgb(var(--v-theme-app-border));
}

.topic__name {
  flex: 1 1 220px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.topic__bar {
  flex: 0 0 140px;
  width: 140px;
}

.competency + .competency {
  border-top: 1px solid rgb(var(--v-theme-app-border));
}

.competency__name {
  flex: 1 1 260px;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
