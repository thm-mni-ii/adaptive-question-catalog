<script setup lang="ts">
import { computed } from 'vue'
import LearningStatusBar from '@/components/LearningStatusBar.vue'
import type { CompetencyGraphNodeData } from '@/composables/useCompetencyGraph'
import { getDifficultyLabel, getQuestionTypeMeta } from '@/composables/questionTypeMeta'
import {
  countLearningStatuses,
  LEARNING_STATUSES,
  type LearningStatus
} from '@/composables/studyProgress'
import type { Competency, Question } from '@/model/types'

const props = defineProps<{
  node: CompetencyGraphNodeData
  competencies: Competency[]
  questionsOf: (competencyId: string) => Question[]
  statuses?: Map<string, { status: LearningStatus; answers: number }>
  readonly?: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', id: string): void
  (e: 'addChild', competencyId: string): void
  (e: 'addQuestion', competencyId: string): void
  (e: 'linkQuestion', competencyId: string): void
  (e: 'editCompetency', competencyId: string): void
  (e: 'removeCompetency', competencyId: string): void
  (e: 'editQuestion', question: Question): void
  (e: 'unlinkQuestion', questionId: string): void
}>()

const STEPS = (['practice', 'progress', 'solid'] as const).map(
  (value) => LEARNING_STATUSES.find((status) => status.value === value)!
)

const byId = computed(() => new Map(props.competencies.map((item) => [item.id, item])))
const question = computed(() =>
  props.node.type === 'question' ? (props.node.data as Question) : null
)
const competency = computed(() =>
  props.node.type.startsWith('competency') ? (props.node.data as Competency) : null
)

const path = computed(() => {
  const names: string[] = []
  let parent = byId.value.get(competency.value?.parentId ?? '')
  while (parent && names.length < 10) {
    names.unshift(parent.name)
    parent = byId.value.get(parent.parentId ?? '')
  }
  return names.join(' › ')
})
const eyebrow = computed(() => {
  if (question.value) return 'Aufgabe'
  return path.value || 'Hauptkompetenz'
})

const childrenOf = (id?: string) => props.competencies.filter((item) => item.parentId === id)
const children = computed(() => (competency.value ? childrenOf(competency.value.id) : []))
const prerequisites = computed(() =>
  (competency.value?.prerequisites ?? []).map((item) => ({
    id: item.competencyId,
    name: byId.value.get(item.competencyId)?.name,
    level: Math.round(item.minimumMastery * 100)
  }))
)
const questions = computed(() => (competency.value ? props.questionsOf(competency.value.id) : []))
const questionCompetencies = computed(() =>
  (question.value?.competencyIds ?? []).flatMap((id) => byId.value.get(id) ?? [])
)

const questionCount = (count: number) => `${count} ${count === 1 ? 'Aufgabe' : 'Aufgaben'}`

function statusOf(id: string) {
  const entry = props.statuses?.get(id)
  const info = LEARNING_STATUSES.find((status) => status.value === entry?.status)
  return entry && info ? { ...info, answers: entry.answers } : null
}
const status = computed(() => (competency.value ? statusOf(competency.value.id) : null))
const currentStep = computed(() => STEPS.findIndex((step) => step.value === status.value?.value))

function descendantsOf(id: string): Competency[] {
  return childrenOf(id).flatMap((child) => [child, ...descendantsOf(child.id)])
}
const childCounts = computed(() => {
  if (!props.statuses || !competency.value) return null
  const counts = countLearningStatuses(
    descendantsOf(competency.value.id).map((item) => props.statuses?.get(item.id)?.status ?? null)
  )
  return counts.total > 0 ? counts : null
})

function childNote(id: string): string {
  if (props.statuses) return statusOf(id)?.label ?? 'Ohne eigene Aufgaben'
  return questionCount(props.questionsOf(id).length)
}
</script>

<template>
  <v-card border rounded="lg" elevation="4" class="details" aria-live="polite">
    <header class="details__header">
      <span v-if="question" class="details__icon">
        <v-icon :icon="getQuestionTypeMeta(question).icon" size="26" color="primary" />
      </span>
      <div class="details__title">
        <div class="text-body-2 text-medium-emphasis">{{ eyebrow }}</div>
        <h3 class="text-h6 font-weight-bold">
          {{ competency?.name ?? (question?.title || question?.text) }}
        </h3>
      </div>
      <v-btn
        icon="mdi-close"
        variant="text"
        size="small"
        class="mt-n1 mr-n2"
        aria-label="Details schließen"
        @click="emit('close')"
      />
    </header>

    <div class="details__body">
      <template v-if="competency">
        <section v-if="status" class="box">
          <div class="d-flex align-baseline flex-wrap justify-space-between ga-2 mb-3">
            <span class="text-subtitle-1 font-weight-bold">Lernstand</span>
            <span class="text-body-2 text-medium-emphasis">
              {{
                status.answers
                  ? `${status.answers} ${status.answers === 1 ? 'Antwort' : 'Antworten'} bisher`
                  : 'Noch keine Antwort'
              }}
            </span>
          </div>
          <ol class="steps">
            <li
              v-for="(step, index) in STEPS"
              :key="step.value"
              :class="index === currentStep ? 'font-weight-bold' : 'text-medium-emphasis'"
              :aria-current="index === currentStep ? 'step' : undefined"
            >
              <span
                class="steps__bar"
                :style="index <= currentStep ? { background: status.color } : undefined"
              />
              {{ step.label }}
            </li>
          </ol>
        </section>

        <section v-if="childCounts" class="box">
          <div class="d-flex align-baseline flex-wrap justify-space-between ga-2 mb-3">
            <span class="text-h6 font-weight-bold">
              {{ childCounts.total - childCounts.open }} von {{ childCounts.total }} geübt
            </span>
            <span class="text-body-2 text-medium-emphasis">{{ childCounts.solid }} sicher</span>
          </div>
          <LearningStatusBar :counts="childCounts" />
        </section>

        <p v-if="competency.description" class="text-body-1 mb-0">{{ competency.description }}</p>

        <div v-if="!readonly" class="d-flex flex-wrap align-center ga-2">
          <v-btn
            color="primary"
            variant="flat"
            prepend-icon="mdi-plus"
            @click="emit('addQuestion', competency.id)"
          >
            Neue Aufgabe
          </v-btn>
          <v-btn
            variant="tonal"
            color="primary"
            prepend-icon="mdi-plus"
            @click="emit('addChild', competency.id)"
          >
            Unterkompetenz
          </v-btn>
          <v-menu>
            <template #activator="{ props: menuProps }">
              <v-btn
                v-bind="menuProps"
                icon="mdi-dots-vertical"
                variant="text"
                size="small"
                aria-label="Weitere Aktionen"
              />
            </template>
            <v-list density="compact">
              <v-list-item
                prepend-icon="mdi-pencil-outline"
                title="Bearbeiten und Voraussetzungen"
                @click="emit('editCompetency', competency.id)"
              />
              <v-list-item
                prepend-icon="mdi-link-variant"
                title="Vorhandene Aufgaben zuordnen"
                @click="emit('linkQuestion', competency.id)"
              />
              <v-list-item
                prepend-icon="mdi-close-circle-outline"
                title="Aus Kurs entfernen"
                base-color="error"
                @click="emit('removeCompetency', competency.id)"
              />
            </v-list>
          </v-menu>
        </div>

        <section v-if="children.length">
          <h4 class="text-subtitle-1 font-weight-bold mb-2">
            Unterkompetenzen ({{ children.length }})
          </h4>
          <div class="entries">
            <button
              v-for="child in children"
              :key="child.id"
              type="button"
              class="entry"
              @click="emit('select', child.id)"
            >
              <span
                v-if="statuses"
                class="dot"
                :style="{ background: statusOf(child.id)?.color ?? 'transparent' }"
              />
              <span class="entry__text">
                <span class="d-block text-body-1">{{ child.name }}</span>
                <span class="d-block text-body-2 text-medium-emphasis">
                  {{ childNote(child.id) }}
                </span>
              </span>
              <v-icon icon="mdi-chevron-right" size="20" class="text-medium-emphasis" />
            </button>
          </div>
        </section>

        <section v-if="prerequisites.length">
          <h4 class="text-subtitle-1 font-weight-bold mb-2">Setzt voraus</h4>
          <div class="entries">
            <template v-for="item in prerequisites" :key="item.id">
              <button
                v-if="item.name"
                type="button"
                class="entry"
                @click="emit('select', item.id)"
              >
                <v-icon icon="mdi-arrow-left-bottom" size="22" color="primary" />
                <span class="entry__text">
                  <span class="d-block text-body-1">{{ item.name }}</span>
                  <span class="d-block text-body-2 text-medium-emphasis">
                    ab {{ item.level }} %
                  </span>
                </span>
                <v-icon icon="mdi-chevron-right" size="20" class="text-medium-emphasis" />
              </button>
              <p v-else class="text-body-2 text-medium-emphasis mb-0">
                Kompetenz aus einem anderen Kurs (ab {{ item.level }} %)
              </p>
            </template>
          </div>
        </section>

        <template v-if="readonly">
          <p
            v-if="questions.length || !children.length"
            class="d-flex align-center ga-3 text-body-1 mb-0"
          >
            <v-icon icon="mdi-help-circle-outline" size="22" color="primary" />
            {{
              questions.length
                ? `${questionCount(questions.length)} zum Üben`
                : 'Noch keine Aufgaben'
            }}
          </p>
        </template>
        <section v-else>
          <h4 class="text-subtitle-1 font-weight-bold mb-2">Aufgaben ({{ questions.length }})</h4>
          <div v-if="questions.length" class="entries">
            <button
              v-for="item in questions"
              :key="item.id"
              type="button"
              class="entry"
              @click="emit('select', item.id)"
            >
              <v-icon :icon="getQuestionTypeMeta(item).icon" size="22" color="primary" />
              <span class="entry__text">
                <span class="entry__question text-body-1">{{ item.title || item.text }}</span>
                <span class="d-block text-body-2 text-medium-emphasis">
                  {{ getQuestionTypeMeta(item).label }} · {{ getDifficultyLabel(item.difficulty) }}
                </span>
              </span>
              <v-icon icon="mdi-chevron-right" size="20" class="text-medium-emphasis" />
            </button>
          </div>
          <p v-else class="text-body-1 text-medium-emphasis mb-0">
            Direkt zu dieser Kompetenz gibt es keine Aufgaben.
          </p>
        </section>
      </template>

      <template v-else-if="question">
        <div class="d-flex flex-wrap ga-2">
          <v-chip color="primary" variant="tonal">{{ getQuestionTypeMeta(question).label }}</v-chip>
          <v-chip color="primary" variant="tonal">
            {{ getDifficultyLabel(question.difficulty) }}
          </v-chip>
        </div>
        <p v-if="question.title && question.text !== question.title" class="text-body-1 mb-0">
          {{ question.text }}
        </p>
        <div v-if="!readonly" class="d-flex flex-wrap ga-2">
          <v-btn
            color="primary"
            variant="flat"
            prepend-icon="mdi-pencil-outline"
            @click="emit('editQuestion', question)"
          >
            Bearbeiten
          </v-btn>
          <v-btn variant="text" color="error" @click="emit('unlinkQuestion', question.id)">
            Aus Kurs lösen
          </v-btn>
        </div>
        <section v-if="questionCompetencies.length">
          <h4 class="text-subtitle-1 font-weight-bold mb-2">Übt</h4>
          <div class="entries">
            <button
              v-for="item in questionCompetencies"
              :key="item.id"
              type="button"
              class="entry"
              @click="emit('select', item.id)"
            >
              <span class="entry__text text-body-1">{{ item.name }}</span>
              <v-icon icon="mdi-chevron-right" size="20" class="text-medium-emphasis" />
            </button>
          </div>
        </section>
      </template>
    </div>
  </v-card>
</template>

<style scoped>
.details {
  display: flex;
  flex-direction: column;
}

.details__header {
  display: flex;
  flex: none;
  align-items: flex-start;
  gap: 14px;
  padding: 20px;
  background: rgba(var(--v-theme-primary), 0.07);
}

.details__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 48px;
  height: 48px;
  background: rgb(var(--v-theme-surface));
  border-radius: 12px;
}

.details__title {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.details__title h3 {
  line-height: 1.35;
}

.details__body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-height: 0;
  padding: 20px;
  overflow-y: auto;
}

.details__body > * {
  flex: none;
}

.box {
  padding: 16px;
  border: 1px solid rgb(var(--v-theme-app-border));
  border-radius: 10px;
}

.steps {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 0;
  font-size: 0.875rem;
  line-height: 1.3;
  text-align: center;
  list-style: none;
}

.steps__bar {
  display: block;
  height: 12px;
  margin-bottom: 6px;
  background: rgb(var(--v-theme-app-border));
  border-radius: 999px;
}

.entries {
  display: grid;
  gap: 8px;
}

.entry {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  border: 1px solid rgb(var(--v-theme-app-border));
  border-radius: 10px;
}

.entry:hover,
.entry:focus-visible {
  background: rgba(var(--v-theme-primary), 0.05);
  border-color: rgb(var(--v-theme-primary));
}

.entry__text {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.entry__question {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.dot {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
}
</style>
