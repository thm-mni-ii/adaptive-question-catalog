import type { Competency, Question, StudySession } from '@/model/types'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'

export function getLatestCourseSession(
  sessions: StudySession[],
  courseId: string
): StudySession | null {
  return (
    sessions
      .filter((session) => session.courseId === courseId)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null
  )
}

export function getOpenCourseSession(
  sessions: StudySession[],
  courseId: string
): StudySession | null {
  const latestStartedSession = sessions
    .filter((session) => session.courseId === courseId)
    .sort((a, b) => b.startedAt - a.startedAt || b.updatedAt - a.updatedAt)[0]

  return latestStartedSession?.completedAt == null ? latestStartedSession ?? null : null
}

/**
 * Lernstand in Worten. Einzelne Prozentwerte wirken genauer, als die Schätzung
 * ist: Schon eine richtige Antwort ergibt rechnerisch über 80 %.
 */
export type LearningStatus = 'solid' | 'progress' | 'practice' | 'open'
export type LearningStatusCounts = Record<LearningStatus, number> & { total: number }

export const LEARNING_STATUSES: Array<{ value: LearningStatus; label: string; color: string }> = [
  { value: 'solid', label: 'Sicher', color: 'rgb(var(--v-theme-primary))' },
  { value: 'progress', label: 'Auf gutem Weg', color: 'rgb(var(--v-theme-primary-light))' },
  { value: 'practice', label: 'Braucht Übung', color: 'rgb(var(--v-theme-warning))' },
  { value: 'open', label: 'Noch nicht geübt', color: 'rgb(var(--v-theme-app-border-strong))' }
]

const SOLID_SCORE = 0.75
const SOLID_ANSWERS = 2

export function getLearningStatus(
  state: { score: number; timesAssessed: number } | undefined
): LearningStatus {
  if (!state || state.timesAssessed === 0) return 'open'
  if (state.score >= SOLID_SCORE && state.timesAssessed >= SOLID_ANSWERS) return 'solid'
  return state.score >= 0.5 ? 'progress' : 'practice'
}

/** Kompetenzen, zu denen Übungen Aufgaben stellen können. Reine Gruppen gehören nicht dazu. */
export function getPracticableIds(questions: Question[]): Set<string> {
  return new Set(
    questions.filter((question) => !question.excludeFromAlgorithm).flatMap(getQuestionCompetencyIds)
  )
}

export function countLearningStatuses(
  statuses: Array<LearningStatus | null>
): LearningStatusCounts {
  const counts = { solid: 0, progress: 0, practice: 0, open: 0, total: 0 }
  for (const status of statuses) {
    if (!status) continue
    counts[status] += 1
    counts.total += 1
  }
  return counts
}

export function getCourseStatusCounts(
  session: StudySession | null,
  competencies: Competency[],
  questions: Question[]
): LearningStatusCounts {
  const practicableIds = getPracticableIds(questions)
  return countLearningStatuses(
    competencies.map(({ id }) => {
      const state = session?.competencies[id]
      return state?.timesAssessed || practicableIds.has(id) ? getLearningStatus(state) : null
    })
  )
}
