<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import EditQuestion from '@/components/EditQuestion.vue'
import type Question from '@/model/Question'
import questionService from '@/services/question.service'
import { useCourseContentStore } from '@/stores/courseContentStore'

const route = useRoute()
const router = useRouter()
const content = useCourseContentStore()

const courseId = computed(() => String(route.params.courseId))
const questionId = route.params.questionId ? String(route.params.questionId) : null
const presetCompetencyId = route.query.kompetenz ? String(route.query.kompetenz) : null

const editor = ref<InstanceType<typeof EditQuestion>>()
const question = shallowRef<Question>()
const loadError = ref(false)
const isReady = ref(false)

const competency = computed(() =>
  content.topics
    .flatMap((topic) => topic.items)
    .find((item) => item.competency.id === presetCompetencyId)
)

async function load() {
  loadError.value = false
  try {
    if (questionId) question.value = (await questionService.getQuestion(questionId)).data
    isReady.value = true
  } catch (error) {
    console.error('Aufgabe konnte nicht geladen werden.', error)
    loadError.value = true
  }
}

/** Zurück dorthin, wo die Aufgabe geöffnet wurde, sonst zur Liste ihrer Kompetenz. */
function leave(saved?: Question) {
  const previous = router.options.history.state.back
  if (typeof previous === 'string' && previous.startsWith(`/courses/${courseId.value}`)) {
    router.back()
    return
  }
  const target = presetCompetencyId ?? (saved ?? question.value)?.competencyIds[0]
  void router.push({
    name: 'courseQuestions',
    params: { courseId: courseId.value },
    query: target ? { kompetenz: target } : {}
  })
}

async function onSaved(saved: Question, createNext: boolean) {
  content.showMessage(
    createNext ? 'Aufgabe gespeichert. Weiter mit der nächsten.' : 'Aufgabe gespeichert.'
  )
  if (!createNext) leave(saved)
  await content.load(courseId.value)
}

function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (editor.value?.isDirty) event.preventDefault()
}

onBeforeRouteLeave(async () => (await editor.value?.confirmDiscard()) ?? true)
onMounted(() => {
  window.addEventListener('beforeunload', warnBeforeUnload)
  void load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
</script>

<template>
  <v-container class="page py-6">
    <div class="d-flex align-center flex-wrap ga-3 mb-3">
      <v-btn variant="text" color="primary" prepend-icon="mdi-arrow-left" @click="leave()">
        Zurück
      </v-btn>
      <span v-if="competency" class="text-body-1">
        Aufgabe für <strong>{{ competency.competency.name }}</strong>
      </span>
    </div>

    <v-alert v-if="loadError" type="error" variant="tonal">
      Die Aufgabe konnte nicht geladen werden.
      <template #append>
        <v-btn variant="text" @click="load">Erneut laden</v-btn>
      </template>
    </v-alert>
    <v-skeleton-loader v-else-if="!isReady" type="article, list-item@4" />
    <EditQuestion
      v-else
      ref="editor"
      :input-question="question"
      :is-new="!questionId"
      :preset-competency-ids="presetCompetencyId ? [presetCompetencyId] : []"
      :course-id="courseId"
      :allow-next="!questionId"
      @update="onSaved"
      @cancel="leave()"
    />
  </v-container>
</template>

<style scoped>
.page {
  max-width: 960px;
}
</style>
