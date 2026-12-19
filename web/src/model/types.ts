import type QuestionType from '@/enums/QuestionType'
import type { Choice } from './questionTypes/Choice'
import type FillInTheBlanks from './questionTypes/FillInTheBlanks'
import type { Matching } from './questionTypes/Matching'
import type { StudyAlgorithmConfig } from './StudyAlgorithmConfig'

/**
 * Competency: fachlich abgegrenzte, beobachtbare Kompetenz.
 *
 * `parentId` beschreibt ausschließlich die Taxonomie bzw. Darstellung im
 * Kompetenzbaum. Sie leitet keine Lernreihenfolge ab. Fachliche
 * Voraussetzungen werden getrennt über `prerequisites` modelliert.
 */
export interface Competency {
  id: string
  name: string
  description?: string
  courseIds?: string[]
  parentId?: string | null
  category?: string
  prerequisites?: CompetencyPrerequisite[]
}

/**
 * Gerichtete Lernvoraussetzung zwischen zwei Kompetenzen.
 * Die Zielkompetenz wird erst angeboten, wenn die Quellkompetenz mindestens
 * den angegebenen Beherrschungsgrad erreicht hat.
 */
export interface CompetencyPrerequisite {
  competencyId: string
  minimumMastery: number
}

/**
 * Explizite Verknüpfung zwischen Item und Kompetenz im Q-Matrix-Sinn.
 * Damit können Items mehrere Kompetenzen mit unterschiedlicher Rolle/Weight referenzieren.
 */
export interface QuestionCompetencyLink {
  competencyId: string
  weight?: number
  // Semantik der Verknüpfung: required wirkt als Kernattribut, supporting als Nebenattribut
  relation?: 'required' | 'supporting'
}

/**
 * Aufgabe im Lern- und Diagnosemodell. `questionType` und `questionConfiguration`
 * entsprechen dem API-Format in `model/Question.ts`.
 */
export interface Question {
  id: string
  text: string
  title?: string
  /**
   * @deprecated Kompakte Legacy-Form. `competencyLinks` ist die Source of
   * Truth für Kompetenz-Zuordnungen; `competencyIds` wird daraus abgeleitet
   * und nur noch für Rückwärtskompatibilität mitgeführt.
   */
  competencyIds: string[]
  competencyLinks?: QuestionCompetencyLink[]
  questionType: QuestionType
  questionConfiguration: Choice | FillInTheBlanks | Matching
  difficulty: number
  excludeFromAlgorithm?: boolean
}

export interface CompetencyState {
  competencyId: string
  score: number
  timesAssessed: number
  lastAssessedAt: number | null
}

export interface AnswerRecord {
  questionId: string
  competencyIds: string[]
  score: number
  answeredAt: number
}

export type EvaluationSource = 'automatic' | 'manual-self-assessment' | 'teacher-review'

/**
 * Ergebnis einer Antwortbewertung. `isCorrect` bleibt bei Teilpunkten oder
 * Selbsteinschätzungen bewusst optional.
 */
export interface AnswerEvaluation {
  score: number
  isCorrect?: boolean
  source: EvaluationSource
}

/**
 * Unveränderliches Lernereignis. Es ist die fachliche Grundlage für spätere
 * Verlaufsansichten, Reproduzierbarkeit und Knowledge Tracing.
 */
export interface QuestionAttempt {
  id: string
  clientAttemptId?: string
  sessionStateAfter?: StudySessionReplacement
  predictionBefore?: number
  sessionId: string
  studentId: string
  questionId: string
  targetCompetencyId: string
  competencyIds: string[]
  evaluation: AnswerEvaluation
  responsePayload?: unknown
  submittedAt: number
  responseTimeMs: number
}

/** Adaptive state committed with an attempt; identity and algorithm stay server-owned. */
export type StudySessionReplacement = Omit<StudySession, 'id' | 'studentId' | 'history' | 'algorithm'>

export interface StudySession {
  id: string
  studentId: string
  courseId?: string | null
  algorithm: {
    configuration: StudyAlgorithmConfig
    courseConfigurationRevision: number
  }
  startedAt: number
  updatedAt: number
  completedAt?: number | null
  competencies: Record<string, CompetencyState>
  history: AnswerRecord[]
  recentQuestionIds: string[]
  excludedQuestionIds: string[]
  // Kompetenz, bei der die Übung für mehrere Aufgaben bleibt (Stickiness).
  currentCompetencyId: string | null
  questionsInCurrentCompetency: number
}

export interface NextQuestion {
  question: Question
  targetCompetency: Competency
}

export interface AnswerResult {
  updatedCompetencies: string[]
  sessionComplete: boolean
}

export interface ProgressItem {
  competencyId: string
  label: string
  score: number
  timesAssessed: number
  uncertainty: number
  certainty: number
}
