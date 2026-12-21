import { ref } from 'vue'
import { buildAnswerFeedback, type AnswerFeedback } from '@/composables/answerFeedback'
import { useStudySessionStore } from '@/stores/studySessionStore'

interface AnswerSubmission {
  score: number
  isCorrect: boolean
  responsePayload: unknown
  optionOrder: number[]
}

export function useStudyAnswer() {
  const store = useStudySessionStore()
  // Feedback zur zuletzt beantworteten Aufgabe. Solange gesetzt, bleibt die
  // Auflösung sichtbar, obwohl der Store bereits zur nächsten Aufgabe gewechselt hat.
  const answerFeedback = ref<AnswerFeedback | null>(null)

  const submitAnswer = async (answer: AnswerSubmission) => {
    const answeredQuestion = store.currentQuestion
    if (!answeredQuestion) {
      console.warn('Keine aktuelle Aufgabe vorhanden')
      return
    }

    await store.submitAnswer(
      { score: answer.score, isCorrect: answer.isCorrect, source: 'automatic' },
      answer.responsePayload
    )
    answerFeedback.value = buildAnswerFeedback(
      answeredQuestion,
      Math.min(1, Math.max(0, answer.score)),
      answer.responsePayload,
      answer.optionOrder
    )
  }

  const continueAfterFeedback = () => {
    answerFeedback.value = null
  }

  return { store, answerFeedback, submitAnswer, continueAfterFeedback }
}
