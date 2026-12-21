import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Competency, Question } from '@/model/types'
import { fromEditableQuestion, toEditableQuestion } from '@/composables/competencyGraphQuestionAdapter'
import { buildCourseOutline, summarizeOutline } from '@/composables/courseOutline'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'
import competencyService from '@/services/competency.service'
import questionService from '@/services/question.service'
import studyContentService from '@/services/studyContent.service'

/**
 * Inhalte des gerade geöffneten Kurses. Alle Bereiche greifen auf denselben
 * Stand zu, damit Gliederung, Aufgaben und Graph zueinander passen.
 */
export const useCourseContentStore = defineStore('courseContent', () => {
  const courseId = ref('')
  const competencies = ref<Competency[]>([])
  const questions = ref<Question[]>([])
  const isLoading = ref(false)
  const isLoaded = ref(false)
  const loadError = ref<string | null>(null)
  const message = ref({ visible: false, text: '', color: undefined as string | undefined })
  let requestId = 0

  const topics = computed(() => buildCourseOutline(competencies.value, questions.value))
  const summary = computed(() => summarizeOutline(topics.value, questions.value))

  function showMessage(text: string, color?: string) {
    message.value = { visible: true, text, color }
  }

  async function load(id: string): Promise<void> {
    const request = ++requestId
    if (courseId.value !== id) {
      courseId.value = id
      competencies.value = []
      questions.value = []
      isLoaded.value = false
    }
    isLoading.value = true
    loadError.value = null
    try {
      const content = await studyContentService.getCompetencyGraphContent(id)
      if (request !== requestId) return
      competencies.value = content.competencies
      questions.value = content.questions
      isLoaded.value = true
    } catch (error) {
      if (request !== requestId) return
      console.error('Kursinhalte konnten nicht geladen werden.', error)
      loadError.value = 'Die Kursinhalte konnten nicht geladen werden.'
    } finally {
      if (request === requestId) isLoading.value = false
    }
  }

  function subtreeIds(id: string): string[] {
    const result = [id]
    for (let index = 0; index < result.length; index += 1) {
      for (const competency of competencies.value) {
        if (competency.parentId === result[index] && !result.includes(competency.id)) {
          result.push(competency.id)
        }
      }
    }
    return result
  }

  /** Entfernt die Kompetenz samt Unterkompetenzen aus dem Kurs; gelöscht wird nichts. */
  async function removeCompetencyFromCourse(id: string): Promise<void> {
    try {
      for (const competencyId of subtreeIds(id)) {
        const competency = competencies.value.find((item) => item.id === competencyId)
        await competencyService.updateCompetency(competencyId, {
          courseIds: (competency?.courseIds ?? []).filter((item) => item !== courseId.value)
        })
      }
    } finally {
      await load(courseId.value)
    }
  }

  async function saveQuestionCompetencies(question: Question, competencyIds: string[]) {
    await questionService.updateQuestion(
      toEditableQuestion(
        fromEditableQuestion({ ...toEditableQuestion(question), competencyIds }, question)
      )
    )
  }

  async function unlinkQuestion(question: Question, competencyId: string): Promise<void> {
    await saveQuestionCompetencies(
      question,
      getQuestionCompetencyIds(question).filter((id) => id !== competencyId)
    )
    await load(courseId.value)
  }

  /**
   * Aufgaben, die in diesem Kurs übernommen werden können. Aufgaben mit Kompetenzen
   * anderer Kurse bleiben außen vor: Übungen verwenden nur Aufgaben, deren
   * Kompetenzen alle zum Kurs gehören.
   */
  async function getLinkableQuestions(): Promise<Question[]> {
    const ids = new Set(competencies.value.map((competency) => competency.id))
    const { questions: pool } = await studyContentService.getStudyContent()
    return pool
      .map((question) => ({ ...question, competencyIds: getQuestionCompetencyIds(question) }))
      .filter((question) => question.competencyIds.every((id) => ids.has(id)))
  }

  async function linkQuestions(selected: Question[], competencyId: string): Promise<void> {
    try {
      for (const question of selected) {
        await saveQuestionCompetencies(question, [
          ...new Set([...getQuestionCompetencyIds(question), competencyId])
        ])
      }
    } finally {
      await load(courseId.value)
    }
  }

  async function deleteQuestion(id: string): Promise<void> {
    await questionService.deleteQuestion(id)
    await load(courseId.value)
  }

  return {
    courseId,
    competencies,
    questions,
    isLoading,
    isLoaded,
    loadError,
    message,
    topics,
    summary,
    showMessage,
    load,
    subtreeIds,
    removeCompetencyFromCourse,
    unlinkQuestion,
    getLinkableQuestions,
    linkQuestions,
    deleteQuestion
  }
})
