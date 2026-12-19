<template>
  <DialogEditCompetency v-if="canEdit" ref="dialogEditCompetency" />
  <DialogLinkExistingQuestion v-if="canEdit" ref="dialogLinkExistingQuestion" />
  <DialogConfirm v-if="canEdit" ref="dialogConfirm" />

  <section class="graph-view" :class="{ 'graph-view--narrow': isNarrow }">
    <v-progress-linear
      v-if="!content.isLoaded && !content.loadError"
      indeterminate
      color="primary"
    />
    <template v-if="content.isLoaded">
      <div class="graph-view__stage">
        <CompetencyGraphContainer
          :key="isNarrow ? 'narrow' : 'wide'"
          ref="container"
          v-model:zoom-level="zoomLevel"
          class="graph-view__graph"
          :graph-nodes="graphNodes"
          :graph-edges="graphEdges"
          :layouts="layouts"
          :configs="configs"
          :event-handlers="handlers"
          :selected-nodes="detailNode ? [detailNode.data.id] : []"
          :readonly="!canEdit"
          @add-competency="editCompetency()"
        />
        <div v-if="detailNode" ref="details" class="graph-view__details">
          <CompetencyGraphDetails
            :key="detailNode.data.id"
            class="graph-view__card"
            :node="detailNode"
            :competencies="competencies"
            :questions-of="questionsOf"
            :statuses="statuses"
            :readonly="!canEdit"
            @close="selectCourse"
            @select="selectedNodeId = $event"
            @add-child="editCompetency(undefined, $event)"
            @add-question="editQuestion(undefined, $event)"
            @link-question="linkExistingQuestion($event)"
            @edit-competency="editCompetency($event)"
            @remove-competency="confirmDeleteCompetency($event)"
            @edit-question="editQuestion($event)"
            @unlink-question="confirmDeleteQuestion($event)"
          />
        </div>
      </div>
      <div class="d-flex flex-wrap align-center mt-3 text-body-2 legend">
        <span v-for="entry in legend" :key="entry.label" class="d-flex align-center">
          <span class="dot mr-2" :style="{ background: entry.color }" />
          {{ entry.label }}
        </span>
        <span class="text-medium-emphasis">
          Ein Klick auf einen Punkt zeigt die Details.
        </span>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import type * as vNG from 'v-network-graph'
import DialogEditCompetency from '@/dialog/DialogEditCompetency.vue'
import DialogLinkExistingQuestion from '@/dialog/DialogLinkExistingQuestion.vue'
import DialogConfirm from '@/dialog/DialogConfirm.vue'
import CompetencyGraphContainer from '@/components/CompetencyGraphContainer.vue'
import CompetencyGraphDetails from '@/components/competency-graph/CompetencyGraphDetails.vue'
import { useCompetencyActions } from '@/composables/useCompetencyActions'
import { useCompetencyGraph } from '@/composables/useCompetencyGraph'
import { LEARNING_STATUSES, type LearningStatus } from '@/composables/studyProgress'
import { BORDER_STRONG, competencyGraphPalette } from '@/plugins/vuetify'
import type { Question } from '@/model/types'
import {
  toEditableQuestion,
  fromEditableQuestion
} from '@/composables/competencyGraphQuestionAdapter'
import questionService from '@/services/question.service'
import { apiErrorMessage } from '@/services/apiErrorMessage'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'
import { useAuthStore } from '@/stores/authStore'
import { useCourseContentStore } from '@/stores/courseContentStore'

/** Graph zu denselben Inhalten wie die Liste; geladen wird im gemeinsamen Kurs-Speicher. */
const props = defineProps<{
  /** Vorschau für Lehrende: ansehen wie Lernende, ohne zu bearbeiten. */
  readonly?: boolean
  /** Lernstand je Kompetenz; färbt den Graph ein. */
  statuses?: Map<string, { status: LearningStatus; answers: number }>
}>()
const router = useRouter()
const authStore = useAuthStore()
const content = useCourseContentStore()
const canEdit = computed(() => authStore.canEdit && !props.readonly)
// Darunter passen Graph und Details nicht mehr nebeneinander.
const { width } = useDisplay()
const isNarrow = computed(() => width.value < 860)

const dialogEditCompetency = ref<typeof DialogEditCompetency>()
const dialogLinkExistingQuestion = ref<typeof DialogLinkExistingQuestion>()
const dialogConfirm = ref<typeof DialogConfirm>()
const actions = useCompetencyActions({
  confirm: dialogConfirm,
  edit: dialogEditCompetency,
  link: dialogLinkExistingQuestion
})

// Der Graph zeichnet als SVG und braucht feste Farbwerte statt CSS-Variablen.
const STATUS_COLORS: Record<LearningStatus, string> = {
  solid: '#2563EB',
  progress: '#93C5FD',
  practice: '#FB8C00',
  open: BORDER_STRONG
}
const GROUP_COLOR = competencyGraphPalette.edgeFocus

const {
  competencies,
  zoomLevel,
  selectedNodeId,
  selectedNode,
  questions,
  graphNodes,
  graphEdges,
  layouts,
  configs,
  eventHandlers,
  getCompetency,
  selectCourse,
  setGraphData
} = useCompetencyGraph([], [], {
  wheelZoom: !props.readonly,
  narrow: isNarrow,
  competencyColor: (competency) => {
    if (!props.statuses) return undefined
    const status = props.statuses.get(competency.id)?.status
    return status ? STATUS_COLORS[status] : GROUP_COLOR
  }
})

const legend = computed(() => {
  if (props.statuses) {
    return [
      ...LEARNING_STATUSES.map(({ value, label }) => ({ label, color: STATUS_COLORS[value] })),
      { label: 'Ohne eigene Aufgaben', color: GROUP_COLOR }
    ]
  }
  return canEdit.value
    ? [
        { label: 'Kompetenz', color: competencyGraphPalette.accent },
        { label: 'Aufgabe', color: competencyGraphPalette.questionNode }
      ]
    : []
})

const container = ref<InstanceType<typeof CompetencyGraphContainer>>()
const details = ref<HTMLElement>()
const detailNode = computed(() =>
  selectedNode.value && selectedNode.value.type !== 'course' ? selectedNode.value : null
)
const questionsOf = (competencyId: string) =>
  content.questions.filter((question) => getQuestionCompetencyIds(question).includes(competencyId))

const handlers: vNG.EventHandlers = {
  ...eventHandlers,
  'node:click': async (event) => {
    selectedNodeId.value = event.node
    await nextTick()
    // Liegen die Details über dem Graph, darf der angeklickte Punkt nicht darunter verschwinden.
    if (!details.value || !(event.event instanceof MouseEvent)) return
    if (isNarrow.value) {
      details.value.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    } else {
      container.value?.keepLeftOf(event.event.clientX, details.value.offsetWidth + 110)
    }
  }
}

watch(
  [() => content.competencies, () => content.questions, canEdit],
  () => {
    if (content.isLoaded || content.competencies.length > 0) {
      // Lernende sehen Aufgaben erst in der Übung, hier nur die Kompetenzen.
      setGraphData(
        content.courseId,
        content.competencies,
        canEdit.value ? content.questions : []
      )
    }
  },
  { immediate: true }
)

const editQuestion = (question?: Question, presetCompetencyId?: string) => {
  const params = { courseId: content.courseId }
  void router.push(
    question
      ? { name: 'questionEdit', params: { ...params, questionId: question.id } }
      : {
          name: 'questionCreate',
          params,
          query: presetCompetencyId ? { kompetenz: presetCompetencyId } : {}
        }
  )
}

const editCompetency = (competencyId?: string, presetParentId?: string) =>
  actions.editCompetency(competencyId ? getCompetency(competencyId) : undefined, presetParentId)

const linkExistingQuestion = (competencyId: string) => {
  const competency = getCompetency(competencyId)
  if (competency) void actions.linkQuestions(competency)
}

const confirmDeleteCompetency = (competencyId: string) => {
  const competency = getCompetency(competencyId)
  if (competency) void actions.removeCompetency(competency)
}

const saveQuestionCompetencies = async (
  question: Question,
  competencyIds: string[],
  successMessage: string
) => {
  try {
    await questionService.updateQuestion(
      toEditableQuestion(
        fromEditableQuestion({ ...toEditableQuestion(question), competencyIds }, question)
      )
    )
    content.showMessage(successMessage)
  } catch (error) {
    console.error('Aufgabenzuordnung konnte nicht gespeichert werden.', error)
    content.showMessage(
      `Die Zuordnung konnte nicht gespeichert werden: ${apiErrorMessage(error)}`,
      'error'
    )
  }
  await content.load(content.courseId)
}

const confirmDeleteQuestion = async (id: string) => {
  const question = questions.value.find((item) => item.id === id)
  if (!question) return
  const confirmed = await dialogConfirm.value?.openDialog(
    'Aufgabe aus Kurs lösen?',
    `„${question.text}“ gehört danach zu keiner Kompetenz dieses Kurses mehr. Im Aufgabenpool und in anderen Kursen bleibt sie erhalten.`,
    'Lösen'
  )
  if (!confirmed) return
  const courseCompetencyIds = new Set(competencies.value.map((item) => item.id))
  await saveQuestionCompetencies(
    question,
    getQuestionCompetencyIds(question).filter((item) => !courseCompetencyIds.has(item)),
    'Aufgabe aus diesem Kurs gelöst.'
  )
}
</script>

<style scoped>
.graph-view__stage {
  position: relative;
}

.graph-view__graph {
  height: clamp(460px, calc(100dvh - 240px), 820px);
}

.graph-view__details {
  position: absolute;
  top: 12px;
  right: 12px;
  width: min(460px, 48%);
}

.graph-view__card {
  max-height: calc(clamp(460px, calc(100dvh - 240px), 820px) - 24px);
}

.graph-view--narrow .graph-view__graph {
  height: 480px;
}

.graph-view--narrow .graph-view__details {
  position: static;
  width: 100%;
  margin-top: 12px;
}

.graph-view--narrow .graph-view__card {
  max-height: none;
  box-shadow: none !important;
}

.legend {
  gap: 6px 20px;
}

.dot {
  display: inline-block;
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
</style>
