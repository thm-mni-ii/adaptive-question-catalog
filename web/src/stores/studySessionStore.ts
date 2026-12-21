import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { AdaptiveQuizAlgorithm, createSession } from '@/composables/algorithm'
import { getAuthenticatedStudentId } from '@/services/apiV2Client'
import studyContentService from '@/services/studyContent.service'
import { studyProgressRepository as repository } from '@/services/studyProgress.repository'
import studyConfigurationService from '@/services/studyConfiguration.service'
import { DEFAULT_STUDY_ALGORITHM_CONFIG } from '@/model/StudyAlgorithmConfig'
import { getOpenCourseSession } from '@/composables/studyProgress'

import type {
  AnswerEvaluation,
  Competency,
  QuestionAttempt,
  NextQuestion,
  Question,
  StudySession
} from '@/model/types'

export const useStudySessionStore = defineStore('studySession', () => {
  let algo = new AdaptiveQuizAlgorithm()

  const competencies_ref = ref<Competency[]>([])
  const questions_ref = ref<Question[]>([])
  const studyContentLoadError = ref<string | null>(null)
  const savedSessions = ref<StudySession[]>([])

  const session = ref<StudySession | null>(null)

  const currentQuestion = ref<NextQuestion | null>(null)

  const isComplete = ref(false)
  const attempts = ref<QuestionAttempt[]>([])
  const questionPresentedAt = ref<number | null>(null)
  const isSavingAnswer = ref(false)
  const needsRecovery = ref(false)

  const completionMessage = computed(() => {
    if (!session.value || !isComplete.value) return ''
    if (
      session.value.history.length >=
      session.value.algorithm.configuration.session.maxQuestionsPerSession
    ) {
      return 'Alle Aufgaben dieser Übung sind beantwortet.'
    }
    const completion = algo.getCompletionStatus(
      competencies_ref.value,
      questions_ref.value,
      session.value
    )
    if (completion.isComplete) {
      return 'Die Antworten reichen für eine Einschätzung aller Kompetenzen. Das heißt nicht automatisch, dass alle schon sitzen.'
    }
    // Gibt es noch passende Aufgaben, wurde die Übung durch einen Neubeginn beendet.
    return algo.nextQuestion(competencies_ref.value, questions_ref.value, session.value)
      ? 'Diese Übung wurde vorzeitig beendet. Die Antworten zählen trotzdem zum Lernstand.'
      : 'Es steht aktuell keine weitere geeignete Aufgabe zur Verfügung. Die bisherigen Antworten bleiben erhalten.'
  })

  const progress = computed(() => {
    if (!session.value) return []

    return algo.getProgress(competencies_ref.value, session.value)
  })

  const sessionProgress = computed(() => {
    if (!session.value) return 0
    const maximum = session.value.algorithm.configuration.session.maxQuestionsPerSession
    return Math.min(100, (session.value.history.length / maximum) * 100)
  })

  const historyCount = computed(() => session.value?.history.length ?? 0)

  async function loadStudyContent(courseId?: string): Promise<boolean> {
    studyContentLoadError.value = null

    try {
      const { competencies: loadedCompetencies, questions: loadedQuestions } =
        await studyContentService.getStudyContent(courseId)
      competencies_ref.value = loadedCompetencies
      questions_ref.value = loadedQuestions
      return true
    } catch (error) {
      console.error('Lerninhalte konnten nicht geladen werden.', error)
      studyContentLoadError.value =
        'Die Aufgaben konnten nicht geladen werden. Bitte später erneut versuchen.'
      return false
    }
  }

  async function startSession(
    courseId?: string,
    studentId = getAuthenticatedStudentId()
  ): Promise<StudySession | null> {
    if (isSavingAnswer.value) {
      throw new Error('Die aktuelle Antwort wird noch gespeichert.')
    }
    if (courseId) {
      const studentSessions = await repository.getStudentSessions(studentId)
      savedSessions.value = studentSessions
      const openSession = getOpenCourseSession(studentSessions, courseId)
      if (openSession) {
        if (!(await resumeSession(openSession.id))) {
          studyContentLoadError.value =
            studyContentLoadError.value ?? 'Die offene Übung konnte nicht geladen werden.'
          return null
        }
        return session.value
      }
    }

    if (!(await loadStudyContent(courseId))) {
      return null
    }

    if (competencies_ref.value.length === 0) {
      studyContentLoadError.value = 'In diesem Kurs gibt es noch keine Kompetenzen zum Üben.'
      return null
    }

    if (questions_ref.value.length === 0) {
      studyContentLoadError.value = 'In diesem Kurs gibt es noch keine Aufgaben.'
      return null
    }

    let courseConfiguration
    try {
      courseConfiguration = courseId
        ? await studyConfigurationService.get(courseId)
        : {
            effectiveConfig: DEFAULT_STUDY_ALGORITHM_CONFIG,
            revision: 0
          }
    } catch (error) {
      console.error('Kurskonfiguration konnte nicht geladen werden.', error)
      studyContentLoadError.value = 'Die Kurskonfiguration konnte nicht geladen werden.'
      return null
    }

    const historicalAttempts = await repository.getStudentHistory(studentId)
    algo = new AdaptiveQuizAlgorithm(courseConfiguration.effectiveConfig)
    const newSession = {
      ...createSession(
        studentId,
        competencies_ref.value,
        courseConfiguration.effectiveConfig,
        courseConfiguration.revision
      ),
      courseId: courseId ?? null
    }
    attempts.value = []
    needsRecovery.value = false

    currentQuestion.value = null
    isComplete.value = false

    // Die ID vergibt der Server, deshalb zählt der zurückgegebene Datensatz.
    session.value = await repository.createSession(newSession)
    algo = new AdaptiveQuizAlgorithm(session.value.algorithm.configuration)

    for (const attempt of historicalAttempts) {
      const question = questions_ref.value.find((item) => item.id === attempt.questionId)
      if (!question || !session.value) continue

      const ageInDays = Math.max(0, (Date.now() - attempt.submittedAt) / 86_400_000)
      const forgettingFactor = 2 ** (-ageInDays / 30)
      session.value = algo.applyHistoricalEvidence(
        question,
        attempt.evaluation.score,
        session.value,
        forgettingFactor
      )
    }

    if (historicalAttempts.length > 0 && session.value) {
      await repository.saveSession(session.value)
    }
    await advance()
    return session.value
  }

  async function loadSavedSessions(studentId = getAuthenticatedStudentId()): Promise<boolean> {
    studyContentLoadError.value = null
    try {
      savedSessions.value = await repository.getStudentSessions(studentId)
      return true
    } catch (error) {
      console.error('Gespeicherte Lernsitzungen konnten nicht geladen werden.', error)
      studyContentLoadError.value = 'Die bisherigen Übungen konnten nicht geladen werden.'
      return false
    }
  }

  async function restartCourseSession(courseId: string): Promise<StudySession | null> {
    assertSessionMutable()
    const studentId = getAuthenticatedStudentId()
    const studentSessions = await repository.getStudentSessions(studentId)
    for (const openSession of studentSessions.filter(
      (item) => item.courseId === courseId && item.completedAt == null
    )) {
      const now = Date.now()
      const completedSession = { ...openSession, completedAt: now, updatedAt: now }
      await repository.saveSession(completedSession)
      if (session.value?.id === openSession.id) {
        resetSession()
      }
    }
    return startSession(courseId, studentId)
  }

  async function pauseSession(): Promise<void> {
    if (!session.value) {
      throw new Error('Es ist keine Lernsitzung zum Pausieren vorhanden.')
    }
    if (isSavingAnswer.value || needsRecovery.value) {
      throw new Error('Die Antwort muss zuerst gespeichert oder die Session neu geladen werden.')
    }
    await repository.saveSession(session.value)
    resetSession()
  }

  async function advance() {
    if (!session.value) return

    const nextQuestion = algo.nextQuestion(
      competencies_ref.value,
      questions_ref.value,
      session.value
    )
    if (!nextQuestion && session.value.completedAt == null) {
      const now = Math.max(Date.now(), session.value.updatedAt + 1)
      const completedSession = { ...session.value, completedAt: now, updatedAt: now }
      try {
        await repository.saveSession(completedSession)
      } catch (error) {
        needsRecovery.value = true
        throw error
      }
      session.value = completedSession
      isComplete.value = true
    }
    currentQuestion.value = nextQuestion
    questionPresentedAt.value = nextQuestion ? Date.now() : null
  }

  async function submitAnswer(
    evaluation: AnswerEvaluation,
    responsePayload?: unknown
  ): Promise<void> {
    if (!session.value || !currentQuestion.value || isSavingAnswer.value || needsRecovery.value) {
      throw new Error('Aktuell kann keine Antwort gespeichert werden.')
    }
    if (!Number.isFinite(evaluation.score)) {
      throw new Error('Die Bewertung muss eine endliche Zahl sein.')
    }
    isSavingAnswer.value = true
    try {
      const normalizedScore = Math.min(1, Math.max(0, evaluation.score))
      const current = currentQuestion.value
      const submittedAt = Math.max(Date.now(), session.value.updatedAt + 1)
      const mastery =
        session.value.competencies[current.targetCompetency.id]?.score ??
        session.value.algorithm.configuration.model.initialMastery
      const model = session.value.algorithm.configuration.model
      const predictionBefore = mastery * (1 - model.slipRate) + (1 - mastery) * model.guessRate

      const targetCompetencyId = current.targetCompetency.id
      const sessionWithStickiness: StudySession =
        session.value.currentCompetencyId === targetCompetencyId
          ? {
              ...session.value,
              questionsInCurrentCompetency: session.value.questionsInCurrentCompetency + 1
            }
          : {
              ...session.value,
              currentCompetencyId: targetCompetencyId,
              questionsInCurrentCompetency: 1
            }
      const { updatedState, result } = algo.submitAnswer(
        current.question,
        normalizedScore,
        sessionWithStickiness,
        competencies_ref.value,
        questions_ref.value
      )
      updatedState.updatedAt = Math.max(updatedState.updatedAt, submittedAt)
      updatedState.history[updatedState.history.length - 1].answeredAt = submittedAt

      const nextQuestion = result.sessionComplete
        ? null
        : algo.nextQuestion(competencies_ref.value, questions_ref.value, updatedState)
      if (!nextQuestion && updatedState.completedAt == null) {
        updatedState.completedAt = submittedAt
        result.sessionComplete = true
      }
      const { id, studentId, history, algorithm, ...sessionStateAfter } = updatedState
      void id
      void studentId
      void history
      void algorithm
      const attempt: QuestionAttempt = {
        id: crypto.randomUUID(),
        sessionId: updatedState.id,
        studentId: updatedState.studentId,
        questionId: current.question.id,
        targetCompetencyId,
        competencyIds: result.updatedCompetencies,
        evaluation: { ...evaluation, score: normalizedScore },
        responsePayload,
        submittedAt,
        responseTimeMs: Math.max(0, submittedAt - (questionPresentedAt.value ?? submittedAt)),
        predictionBefore,
        sessionStateAfter
      }

      const savedAttempt = await repository.saveAttempt(attempt)
      attempts.value = [...attempts.value, savedAttempt]
      await repository.saveSession(updatedState)
      session.value = updatedState

      isComplete.value = result.sessionComplete
      if (result.sessionComplete) {
        currentQuestion.value = null
        questionPresentedAt.value = null
        return
      }

      currentQuestion.value = nextQuestion
      questionPresentedAt.value = nextQuestion ? Date.now() : null
    } catch (error) {
      needsRecovery.value = true
      throw error
    } finally {
      isSavingAnswer.value = false
    }
  }

  async function resumeSession(sessionId: string): Promise<boolean> {
    if (isSavingAnswer.value) {
      throw new Error('Die aktuelle Antwort wird noch gespeichert.')
    }
    const savedSession = await repository.getSession(sessionId)
    if (!savedSession) {
      return false
    }

    if (!(await loadStudyContent(savedSession.courseId ?? undefined))) {
      return false
    }

    const normalizedSession: StudySession = savedSession.algorithm
      ? savedSession
      : {
          ...savedSession,
          algorithm: {
            configuration: DEFAULT_STUDY_ALGORITHM_CONFIG,
            courseConfigurationRevision: 0
          }
        }
    const initialStates = createSession(
      savedSession.studentId,
      competencies_ref.value,
      normalizedSession.algorithm.configuration
    ).competencies
    const savedAttempts = await repository.getAttempts(sessionId)
    session.value = {
      ...normalizedSession,
      competencies: { ...initialStates, ...normalizedSession.competencies }
    }
    algo = new AdaptiveQuizAlgorithm(normalizedSession.algorithm.configuration)
    attempts.value = savedAttempts
    needsRecovery.value = false
    currentQuestion.value = null
    isComplete.value = savedSession.completedAt != null
    if (isComplete.value) {
      questionPresentedAt.value = null
      return true
    }
    await advance()
    return true
  }

  function resetSession() {
    if (isSavingAnswer.value) {
      throw new Error('Die aktuelle Antwort wird noch gespeichert.')
    }
    session.value = null
    currentQuestion.value = null
    isComplete.value = false
    attempts.value = []
    questionPresentedAt.value = null
    needsRecovery.value = false
  }

  function assertSessionMutable() {
    if (isSavingAnswer.value || needsRecovery.value) {
      throw new Error('Die Antwort muss zuerst gespeichert oder die Session neu geladen werden.')
    }
  }

  return {
    competencies: competencies_ref,
    questions: questions_ref,
    studyContentLoadError,

    session,
    savedSessions,
    currentQuestion,
    isComplete,
    attempts,
    isSavingAnswer,
    needsRecovery,

    progress,
    completionMessage,
    sessionProgress,
    historyCount,

    loadSavedSessions,

    startSession,
    restartCourseSession,
    pauseSession,
    resumeSession,
    submitAnswer,
    resetSession
  }
})
