export interface QuestionCompetencyLink {
  competencyId: string;
  /** Gewichtung der Kompetenz für dieses Item. Default: 1. */
  weight?: number;
  /** required = Kernattribut, supporting = Nebenattribut. */
  relation?: "required" | "supporting";
}

export interface Question {
  id: string;
  text: string;
  title?: string;
  competencyIds: string[];
  /** Erweiterte Q-Matrix-Form mit Mehrfach-Attributen und optionalen Gewichten. */
  competencyLinks?: QuestionCompetencyLink[];
  difficulty: number;
  excludeFromAlgorithm?: boolean;
  questionType?: string;
  /** Typspezifische Konfiguration (Antwortoptionen etc.), Struktur je questionType unterschiedlich. */
  questionConfiguration?: Record<string, unknown>;
}

export type QuestionInput = Omit<Question, "id">;

export type QuestionUpdate = Partial<QuestionInput>;
