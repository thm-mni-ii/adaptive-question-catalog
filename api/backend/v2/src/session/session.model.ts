/**
 * Ohne `history`: Der Verlauf entsteht beim Laden aus den gespeicherten
 * Antworten, damit beide nicht auseinanderlaufen.
 */

export interface CompetencyState {
  competencyId: string;
  score: number;
  timesAssessed: number;
  lastAssessedAt: number | null;
}

export interface StudySession {
  id: string;
  studentId: string;
  courseId?: string | null;
  algorithm: {
    configuration: StudyAlgorithmConfig;
    courseConfigurationRevision: number;
  };
  startedAt: number;
  updatedAt: number;
  completedAt?: number | null;
  competencies: Record<string, CompetencyState>;
  recentQuestionIds: string[];
  excludedQuestionIds: string[];
  /** Competency Stickiness: Aktuelle Kompetenz für mehrere Fragen fokussieren. */
  currentCompetencyId: string | null;
  /** Zähler: Wie viele Fragen wurden bereits zur aktuellen Kompetenz gestellt? */
  questionsInCurrentCompetency: number;
}

/** Eingabe beim Anlegen einer neuen Session. ID und Algorithmus werden serverseitig vergeben. */
export type StudySessionInput = Omit<StudySession, "id" | "algorithm">;
export type StudySessionCreate = StudySessionInput & Pick<StudySession, "algorithm">;

export type StudySessionReplace = Omit<StudySession, "id" | "studentId" | "algorithm">;
import { StudyAlgorithmConfig } from "../studyConfiguration/studyAlgorithmConfig";
