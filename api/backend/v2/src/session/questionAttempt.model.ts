/** Lernereignis; wird nur angelegt und gelesen, nie geändert oder gelöscht. */

import type { StudySessionReplace } from "./session.model";

export type EvaluationSource = "automatic" | "manual-self-assessment" | "teacher-review";

/**
 * Ergebnis einer Antwortbewertung. `isCorrect` bleibt bei Teilpunkten oder
 * Selbsteinschätzungen bewusst optional.
 */
export interface AnswerEvaluation {
  score: number;
  isCorrect?: boolean;
  source: EvaluationSource;
}

export interface QuestionAttempt {
  id: string;
  clientAttemptId?: string;
  sessionStateAfter?: StudySessionReplace;
  predictionBefore?: number;
  sessionId: string;
  studentId: string;
  questionId: string;
  targetCompetencyId: string;
  competencyIds: string[];
  evaluation: AnswerEvaluation;
  responsePayload?: unknown;
  submittedAt: number;
  responseTimeMs: number;
}

/** Eingabe beim Anlegen eines neuen Attempts. Die id wird serverseitig vergeben. */
export type QuestionAttemptInput = Omit<QuestionAttempt, "id">;
